package com.thedynamiclinker.optimal;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.StringReader;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;
import static com.thedynamiclinker.optimal.PlanProtocol.*;

/** Compiled into the disposable emulator copy only. All identities are synthetic. */
final class SignInFixture {
    private static final String TAG="OptimalAuthTest";
    private static final String CLIENT="fixture-issued-client";
    private static final String ACCESS="fixture-access";
    private static final String CODE="fixture-code";
    private static volatile Uri attempt;
    private static JSONArray keys;
    private static void check(boolean ok){if(!ok)throw new IllegalStateException("Invalid fixture state");}
    private static String param(Uri uri,String key){
        String v=uri.getQueryParameter(key);
        check(v!=null&&!v.isEmpty());
        return v;
    }
    static void open(Activity activity,String url){
        Uri auth=Uri.parse(url);
        check(url.startsWith(ISSUER+"/api/accounts/authorize?"));
        check("S256".equals(param(auth,"code_challenge_method")));
        check("dynamic_agent_client".equals(param(auth,"client_id")));
        check(granted(param(auth,"scope")));
        check(API.equals(param(auth,"resource")));
        param(auth,"nonce");param(auth,"ext_agent_host_id");
        Uri dest=Uri.parse(param(auth,"redirect_uri"));
        check("http".equals(dest.getScheme()) && "127.0.0.1".equals(dest.getHost())
                && "/auth/callback".equals(dest.getPath()) && dest.getPort()>0);
        attempt=auth;
        activity.startActivity(new Intent(Settings.ACTION_SETTINGS));
        Log.i(TAG,"settings-open");
        new Thread(()->{
            // Give Android time to freeze a process that lacks a foreground service.
            SystemClock.sleep(19000);
            try(Socket socket=new Socket("127.0.0.1",dest.getPort())){
                socket.setSoTimeout(15000);
                String query=form("state",param(auth,"state"),"code",CODE,"client_id",CLIENT);
                socket.getOutputStream().write(bytes("GET /auth/callback?"+query+" HTTP/1.1\r\nHost: 127.0.0.1:"+
                    dest.getPort()+"\r\nConnection: close\r\n\r\n"));
                String status=new BufferedReader(new InputStreamReader(socket.getInputStream(),StandardCharsets.US_ASCII)).readLine();
                check(status!=null&&(status.contains(" 200 ")||status.contains(" 303 ")||status.contains(" 302 ")));
                Log.i(TAG,"loopback-ok");
            }catch(Exception ignored){Log.e(TAG,"loopback-failed");}
        },"Fixture-callback").start();
    }
    private static String idToken() throws Exception {
        KeyPairGenerator generator=KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair=generator.generateKeyPair();
        RSAPublicKey pub=(RSAPublicKey)pair.getPublic();
        byte[] modulus=pub.getModulus().toByteArray();
        if(modulus[0]==0)modulus=Arrays.copyOfRange(modulus,1,modulus.length);
        keys=new JSONArray().put(new JSONObject().put("kid","fixture").put("kty","RSA")
            .put("alg","RS256").put("use","sig").put("n",url64(modulus))
            .put("e",url64(pub.getPublicExponent().toByteArray())));
        long now=System.currentTimeMillis()/1000;
        JSONObject header=new JSONObject().put("alg","RS256").put("kid","fixture").put("typ","JWT");
        JSONObject claims=new JSONObject().put("iss",ISSUER).put("aud",CLIENT).put("iat",now).put("exp",now+3600)
            .put("nonce",param(attempt,"nonce")).put("sub","fixture-user").put("email","fixture@example.invalid");
        String payload=url64(bytes(header.toString()))+"."+url64(bytes(claims.toString()));
        Signature signer=Signature.getInstance("SHA256withRSA");
        signer.initSign(pair.getPrivate());signer.update(bytes(payload));
        return payload+"."+url64(signer.sign());
    }
    static String request(String endpoint,String access,String body,boolean events)throws Exception {
        if(endpoint.equals(TOKEN)){
            Uri grant=Uri.parse("https://fixture.invalid/?"+body);
            check("authorization_code".equals(param(grant,"grant_type")));
            check(CODE.equals(param(grant,"code"))&&CLIENT.equals(param(grant,"client_id")));
            check(param(attempt,"redirect_uri").equals(param(grant,"redirect_uri")));
            check(API.equals(param(grant,"resource")));
            byte[] hash=MessageDigest.getInstance("SHA-256").digest(bytes(param(grant,"code_verifier")));
            check(param(attempt,"code_challenge").equals(url64(hash)));
            Log.i(TAG,"grant-ok");
            return new JSONObject().put("token_type","Bearer").put("expires_in",3600).put("scope",SCOPE)
                .put("id_token",idToken()).put("access_token",ACCESS).put("refresh_token","fixture-refresh").toString();
        }
        if(endpoint.equals(ISSUER+"/.well-known/jwks.json")){
            check(keys!=null);
            Log.i(TAG,"identity-issued");
            return new JSONObject().put("keys",keys).toString();
        }
        check(ACCESS.equals(access));
        if(endpoint.equals(API+"/models")){
            JSONObject model=new JSONObject().put("slug","fixture-image").put("display_name","Studio model")
                .put("visibility","list").put("input_modalities",new JSONArray().put("text").put("image"));
            Log.i(TAG,attempt==null?"reopened-session":"initial-session");
            return new JSONObject().put("models",new JSONArray().put(model)).toString();
        }
        check(events&&endpoint.equals(API+"/responses"));
        JSONObject req=new JSONObject(body);
        check("fixture-image".equals(req.getString("model")));
        if(!body.contains("data:image")){
            check(req.getBoolean("stream")&&!req.getBoolean("store"));
            String input=req.getJSONArray("input").getJSONObject(0).getString("content");
            if(input.matches("OPTIMAL-[0-9a-f]{8}")){
                String event=new JSONObject().put("type","response.output_text.delta").put("delta",input).toString();
                Log.i(TAG,"check-ok");
                return PlanProtocol.events(new BufferedReader(new StringReader(
                    "data: "+event+"\n\ndata: {\"type\":\"response.completed\"}\n\n")));
            }
            check(input.contains("Show two meters"));
            JSONObject block=new JSONObject().put("type","stepper").put("key","meters").put("label","Meters").put("start",2);
            JSONObject snippet=new JSONObject().put("title","Length").put("place","home").put("blocks",new JSONArray().put(block));
            Log.i(TAG,"extension-ok");
            return snippet.toString();
        }
        JSONObject result=new JSONObject().put("name","Fixture Plum").put("note","Check the flower.")
            .put("crop",new JSONArray("[0,0,1,1]")).put("mode","ink").put("colors",3)
            .put("faint",28).put("solid",132).put("layout","motif")
            .put("warp","#031221").put("weft","#FAD98E");
        String data=new JSONObject().put("type","response.output_text.delta").put("delta",result.toString()).toString();
        Log.i(TAG,"analyze-ok");
        return PlanProtocol.events(new BufferedReader(new StringReader(
            "data: "+data+"\n\ndata: {\"type\":\"response.completed\"}\n\n")));
    }
}
