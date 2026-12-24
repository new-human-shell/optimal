package com.thedynamiclinker.optimal;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.StringReader;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;

/** Offline fixtures only. Uses Android's real JSON parser and security providers. */
public final class PlanProtocolTest {
    private interface Check { void run() throws Exception; }

    private static void expect(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }

    private static <T extends Exception> T rejects(Class<T> type, Check check) throws Exception {
        try { check.run(); }
        catch (Exception e) {
            if (!type.isInstance(e)) throw e;
            return type.cast(e);
        }
        throw new AssertionError("Expected " + type.getName());
    }

    private static String read(String stream) throws Exception {
        return PlanProtocol.events(new BufferedReader(new StringReader(stream)));
    }

    private static String encode(JSONObject obj) {
        return PlanProtocol.url64(PlanProtocol.bytes(obj.toString()));
    }

    private static void identity() throws Exception {
        // All material is generated for this one test run, with a synthetic identity and clock.
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair = generator.generateKeyPair();
        RSAPublicKey pub = (RSAPublicKey)pair.getPublic();
        byte[] modulus = pub.getModulus().toByteArray();
        if (modulus[0] == 0) modulus = Arrays.copyOfRange(modulus, 1, modulus.length);
        JSONArray keys = new JSONArray().put(new JSONObject()
                .put("kid", "fixture").put("kty", "RSA").put("n", PlanProtocol.url64(modulus))
                .put("e", PlanProtocol.url64(pub.getPublicExponent().toByteArray())));
        JSONObject header = new JSONObject().put("alg", "RS256").put("kid", "fixture");
        JSONObject body = new JSONObject().put("iss", PlanProtocol.ISSUER).put("iat", 100)
                .put("exp", 200).put("aud", "test-app").put("nonce", "session").put("sub", "example");
        String payload = encode(header) + "." + encode(body);
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(pair.getPrivate());
        signer.update(PlanProtocol.bytes(payload));
        String id = payload + "." + PlanProtocol.url64(signer.sign());
        expect("example".equals(PlanProtocol.claims(id, "test-app", "session", keys, 150).getString("sub")), "identity");
        rejects(SecurityException.class, () -> PlanProtocol.claims(id, "test-app", "session", keys, 200));
        rejects(SecurityException.class, () -> PlanProtocol.claims(id, "other", "session", keys, 150));
        rejects(SecurityException.class, () -> PlanProtocol.claims(id, "test-app", "other", keys, 150));
        rejects(SecurityException.class, () -> PlanProtocol.claims(id, "test-app", null, keys, 150));
        rejects(SecurityException.class, () -> PlanProtocol.claims(id, "test-app", "session", new JSONArray(), 150));
        body.remove("nonce");
        String renewal = encode(header) + "." + encode(body);
        signer.initSign(pair.getPrivate());
        signer.update(PlanProtocol.bytes(renewal));
        String replacement = renewal + "." + PlanProtocol.url64(signer.sign());
        PlanProtocol.refreshClaims(replacement,"test-app","example",keys,150);
        rejects(SecurityException.class, () -> PlanProtocol.refreshClaims(replacement,"test-app","someone-else",keys,150));
        rejects(SecurityException.class, () -> PlanProtocol.refreshClaims(replacement,"different-app","example",keys,150));
        rejects(SecurityException.class, () -> PlanProtocol.claims(replacement,"test-app","session",keys,150));
    }

    private static void permissions() throws Exception {
        JSONObject reply=new JSONObject().put("scope","openid profile").put("id_token","signed-fixture");
        JSONObject identity=PlanProtocol.credentials(reply,null,100);
        expect(identity.has("id_token")&&!identity.has("access")&&!PlanProtocol.granted(identity.getString("scope")),"identity only");
        reply.put("scope",PlanProtocol.SCOPE);
        rejects(PlanProtocol.Notice.class,()->PlanProtocol.credentials(reply,null,100));
        reply.put("token_type","Bearer").put("expires_in",1000).put("access_token","fixture");
        rejects(PlanProtocol.Notice.class,()->PlanProtocol.credentials(reply,null,100));
        reply.put("refresh_token","renewed");
        reply.remove("id_token");
        reply.remove("scope");
        JSONObject rotated=PlanProtocol.credentials(reply,PlanProtocol.SCOPE,105);
        expect(rotated.getLong("expires")==1105 && PlanProtocol.granted(rotated.getString("scope")) &&
                "renewed".equals(rotated.getString("refresh_token")),"rotate credentials and retain unchanged grants");
        reply.put("scope","openid");
        expect(!PlanProtocol.granted(PlanProtocol.credentials(reply,PlanProtocol.SCOPE,105).getString("scope")),"respect reduced grant");
    }

    private static void image() throws Exception {
        String fixture = "/9j/2Q==";
        JSONObject request = new JSONObject(PlanProtocol.imageRequest("example", fixture));
        expect(!request.getBoolean("store") && request.getBoolean("stream"), "request flags");
        expect("example".equals(request.getString("model")), "chosen model");
        JSONArray content = request.getJSONArray("input").getJSONObject(0).getJSONArray("content");
        expect(content.length() == 2 && "input_text".equals(content.getJSONObject(0).getString("type")), "prompt");
        JSONObject photo = content.getJSONObject(1);
        expect("input_image".equals(photo.getString("type")) &&
                ("data:image/jpeg;base64," + fixture).equals(photo.getString("image_url")), "inline crop");
        rejects(IOException.class, () -> PlanProtocol.imageRequest("example", "invalid"));
        rejects(IOException.class, () -> PlanProtocol.imageRequest("example", fixture + new String(new char[2200000])));
    }

    private static void checkPlan() throws Exception {
        String probe="OPTIMAL-12ab34cd";
        JSONObject body=new JSONObject(PlanProtocol.checkBody("example",probe));
        expect(body.length()==5 && !body.getBoolean("store") && body.getBoolean("stream"),"minimal plan test");
        expect(body.getJSONArray("input").getJSONObject(0).getString("content").equals(probe),"challenge only");
        String delta="data: "+new JSONObject().put("type","response.output_text.delta").put("delta",probe)+"\n\n";
        JSONObject event=new JSONObject().put("type","response.completed");
        JSONObject response=new JSONObject().put("status","completed").put("usage",new JSONObject()
            .put("input_tokens",12).put("output_tokens",5).put("total_tokens",17).put("extra","redacted"));
        event.put("response",response);
        JSONObject receipt=new JSONObject();
        String reply=PlanProtocol.events(new BufferedReader(new StringReader(delta+"data: "+event)),receipt);
        PlanProtocol.verifyEcho(reply,probe);
        expect(receipt.getInt("total_tokens")==17 && receipt.length()==3,"counts only");
        rejects(PlanProtocol.Notice.class,()->PlanProtocol.verifyEcho(reply,probe+"X"));
        rejects(PlanProtocol.Notice.class,()->read(delta));
        response.put("status","incomplete");
        rejects(PlanProtocol.Notice.class,()->read(delta+"data: "+event));
        response.remove("usage");response.put("status","completed");
        JSONObject partial=new JSONObject();
        PlanProtocol.events(new BufferedReader(new StringReader(delta+"data: "+event)),partial);
        expect(partial.length()==0,"no usage reported");
    }

    private static void responses() throws Exception {
        String first = ": keepalive\r\nevent: response.output_text.delta\r\n" +
                "data: {\"type\":\"response.output_text.delta\",\r\ndata: \"delta\":\"梅\"}\r\n\r\n";
        String second = "data:{\"type\":\"response.output_text.delta\",\"delta\":\"花\"}\n\n";
        String done = "data: {\"type\":\"response.completed\"}";
        expect("梅花".equals(read(first + second + done)), "stream assembly and final event at EOF");
        rejects(PlanProtocol.Notice.class, () -> read(done));
        rejects(PlanProtocol.Notice.class, () -> read(first));
        rejects(PlanProtocol.Notice.class, () -> read(first + "data: [DONE]\n\n"));
        for (String type : new String[]{"response.incomplete", "response.failed", "error"}) {
            rejects(PlanProtocol.Notice.class, () -> read(first + "data: {\"type\":\"" + type + "\"}\n\n" + done));
        }
        for (String[] pair : new String[][] {
                {"429","subscription_sharing_usage_limit_exceeded"},
                {"503","subscription_sharing_usage_unavailable"},
                {"503","subscription_sharing_user_unavailable"},
                {"401","subscription_sharing_invalid_user"},
                {"400","subscription_sharing_unsupported_capability"},
                {"403","subscription_sharing_user_not_eligible"},
                {"403","subscription_sharing_route_not_supported"},
                {"403","chatpass_v2_scope_not_authorized"},
                {"403","chatpass_v2_invalid_authorization_context"}}) {
            String code = pair[1];
            JSONObject reason = new JSONObject().put("code",code);
            JSONObject nested = new JSONObject().put("type","response.failed").put("response",
                    new JSONObject().put("error",reason));
            JSONObject direct = new JSONObject().put("type","error").put("code",code);
            for (JSONObject event : new JSONObject[]{nested,direct}) {
                PlanProtocol.HttpFailure failure = rejects(PlanProtocol.HttpFailure.class, () ->
                        read(first + "data: " + event + "\n\n" + done));
                expect(failure.code == Integer.parseInt(pair[0]) && code.equals(failure.reason),
                        "correct recovery for " + code);
            }
        }
        String limit = "subscription_sharing_usage_limit_exceeded";
        JSONObject fallback = new JSONObject().put("error", new JSONObject()
                .put("code",JSONObject.NULL).put("type",limit));
        expect(limit.equals(PlanProtocol.errorCode(fallback.toString())), "null code with structured type");
        for (String unknown : new String[]{"subscription_sharing_usage", limit + "_other", "unknown"}) {
            JSONObject event = new JSONObject().put("type","error").put("code",unknown).put("message",limit);
            PlanProtocol.Notice stopped = rejects(PlanProtocol.Notice.class, () ->
                    read(first + "data: " + event + "\n\n" + done));
            expect(!(stopped instanceof PlanProtocol.HttpFailure), "no quota signal in untrusted text");
        }
        PlanProtocol.HttpFailure limited = new PlanProtocol.HttpFailure(429);
        expect(limited.code==429 && limited.reason.isEmpty() && !limited.getMessage().contains("credits"),
                "an HTTP limit alone does not identify the billing source");
        // Check the exact extension boundary and overflow across separate deltas.
        String maxLengthReply = new String(new char[66000]).replace((char) 0, 'x');
        String full = second.replace("花", maxLengthReply);
        expect(maxLengthReply.equals(read(full + done)), "long plugin reply at maximum size");
        rejects(PlanProtocol.Notice.class, () -> read(full + second + done));
    }

    public static void main(String[] args) throws Exception {
        String form = PlanProtocol.form("name", "Ice Plum", "skip", null, "value", "梅 & +", "blank", "");
        expect("name=Ice+Plum&value=%E6%A2%85+%26+%2B&blank=".equals(form), "form encoding");
        expect(PlanProtocol.granted(PlanProtocol.SCOPE), "required scope requested");
        expect(!PlanProtocol.granted("openid profile " + PlanProtocol.GRANT + ".other"), "exact scope required");
        expect("invalid_grant".equals(PlanProtocol.errorCode(new JSONObject()
            .put("error","invalid_grant").put("error_description","Private").toString())), "OAuth error");
        expect("subscription_sharing_user_not_eligible".equals(PlanProtocol.errorCode(new JSONObject()
            .put("error",new JSONObject().put("code","subscription_sharing_user_not_eligible")).toString())), "model access");
        expect(PlanProtocol.errorCode(new JSONObject().put("error","untrusted-details").toString()).isEmpty(),"keep response private");
        expect(!new PlanProtocol.HttpFailure(400,"invalid_request").unusableRefresh(), "preserve refresh on unrelated 400");
        expect(new PlanProtocol.HttpFailure(400,"invalid_grant").unusableRefresh(), "terminal refresh");
        JSONArray items=new JSONArray().put(new JSONObject().put("visibility","hidden").put("slug","hidden"))
            .put(new JSONObject().put("visibility","list").put("slug","text").put("input_modalities",new JSONArray().put("text")))
            .put(new JSONObject().put("visibility","list").put("slug","vision").put("input_modalities",new JSONArray().put("image")));
        JSONArray shown=PlanProtocol.catalog(new JSONObject().put("models",items).toString());
        expect(shown.length()==1 && "vision".equals(shown.getJSONObject(0).getString("slug")),"visible image model");
        JSONArray textModels=PlanProtocol.catalog(new JSONObject().put("models",items).toString(),false);
        expect(textModels.length()==1 && "text".equals(textModels.getJSONObject(0).getString("slug")),"visible text model");
        JSONObject tool=new JSONObject(PlanProtocol.toolRequest(textModels.getJSONObject(0).getString("slug"),
                new JSONObject().put("instructions","Use this schema").put("input","Add a counter").put("private","discarded")));
        JSONObject input=tool.getJSONArray("input").getJSONObject(0);
        expect(tool.getBoolean("stream")&&!tool.getBoolean("store")&&"text".equals(tool.getString("model"))&&
            "Use this schema".equals(tool.getString("instructions"))&&"user".equals(input.getString("role"))&&
            "Add a counter".equals(input.getString("content"))&&!tool.toString().contains("discarded"),"tool request");
        rejects(PlanProtocol.Notice.class,()-> PlanProtocol.toolRequest("text",new JSONObject().put("instructions","schema").put("input","")));
        JSONArray standard=PlanProtocol.catalog(new JSONObject().put("data",new JSONArray().put(new JSONObject().put("id","gpt-fixture"))).toString());
        expect("gpt-fixture".equals(standard.getJSONObject(0).getString("slug")),"alternate model list");
        rejects(PlanProtocol.Notice.class,()->PlanProtocol.catalog("{}"));
        identity();
        permissions();
        image();
        responses();
        checkPlan();
        System.out.println("Optimal offline protocol tests passed");
    }
}
