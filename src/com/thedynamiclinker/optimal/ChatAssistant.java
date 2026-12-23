package com.thedynamiclinker.optimal;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import static com.thedynamiclinker.optimal.PlanProtocol.*;

/** Optional single-device plan access. Only public account labels, models and
 * suggestions cross the local WebView bridge. All token changes run serially. */
final class ChatAssistant {
    private final Activity activity;
    private final WebView web;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicInteger version=new AtomicInteger();
    private final PlanProtocol net=new PlanProtocol();
    private volatile ServerSocket receiver;
    private volatile boolean closed;
    private JSONObject db;
    private JSONArray models=new JSONArray();
    private static final String KEY="Optimal-Plan-1";
    private static final String DYNAMIC="dynamic_agent_client";
    private static final String REVOKE=ISSUER+"/api/accounts/oauth/revoke";
    ChatAssistant(Activity a,WebView w){ activity=a; web=w; }
    private long now(){return System.currentTimeMillis()/1000;}
    private String random(){
        byte[] b=new byte[32]; new SecureRandom().nextBytes(b); return url64(b);
    }

    private SecretKey key(boolean create)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KEY))return (SecretKey)ks.getKey(KEY,null);
        if(!create)throw new Notice("Android could not open saved accounts. You can continue offline.");
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return gen.generateKey();
    }
    private SharedPreferences prefs(){return activity.getSharedPreferences("optimal.plan",0);}
    private void load()throws Exception{
        if(db!=null)return;
        String saved=prefs().getString("accounts",null);
        if(saved==null){
            db=new JSONObject().put("host","urn:uuid:"+UUID.randomUUID()).put("profiles",new JSONArray()).put("selected",-1);
            save();return;
        }
        String[] parts=saved.split("[.]");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,decode(parts[0])));
        db=json(c.doFinal(decode(parts[1])));
    }
    private void save()throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE,key(true));
        String data=url64(c.getIV())+"."+url64(c.doFinal(bytes(db.toString())));
        if(!prefs().edit().putString("accounts",data).commit())throw new IOException();
    }
    private JSONArray profiles()throws Exception{return db.getJSONArray("profiles");}
    private JSONObject current()throws Exception{
        JSONObject p=profiles().optJSONObject(db.optInt("selected",-1));
        if(p==null)throw new Notice("Connect a ChatGPT account first.");
        return p;
    }
    private void open(String url)throws Exception{
        if(closed)throw new IOException();
        Intent browser=new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE);
        android.os.Bundle extras=new android.os.Bundle();extras.putBinder("android.support.customtabs.extra.SESSION",null);browser.putExtras(extras);
        activity.startActivity(browser);
    }

    private Uri callback(ServerSocket ss,String host,String state,int ticket)throws Exception{
        long end=SystemClock.elapsedRealtime()+180000;
        ss.setSoTimeout(1000);
        while(!closed && ticket==version.get() && SystemClock.elapsedRealtime()<end){
            try(Socket s=ss.accept()){
                s.setSoTimeout(2000);
                InputStream in=s.getInputStream(); ByteArrayOutputStream b=new ByteArrayOutputStream();
                int last=0;
                while(b.size()<16384){
                    int v=in.read();if(v<0)break;
                    b.write(v);last=(last<<8)|v;if(last==0x0d0a0d0a)break;
                }
                if(last!=0x0d0a0d0a)continue;
                String[] rows=b.toString("US-ASCII").split("\r\n");
                String[] req=rows[0].split(" ");
                if(req.length!=3||!"GET".equals(req[0])||!req[1].startsWith("/auth/callback?"))continue;
                boolean good=false;
                for(String line:rows)if(("Host: "+host).equalsIgnoreCase(line.trim()))good=true;
                if(!good)continue;
                Uri u=Uri.parse("http://"+host+req[1]);
                if(!state.equals(u.getQueryParameter("state")))continue;
                for(String name:new String[]{"state","code","client_id","error"})
                    if(u.getQueryParameters(name).size()>1)throw new SecurityException();
                String reply="Return to Optimal to finish. You can close this tab.";
                try { s.getOutputStream().write(bytes("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: "+reply.length()+"\r\n\r\n"+reply)); }
                catch(IOException ignored){}
                if(u.getQueryParameter("error")!=null||u.getQueryParameter("code")==null)
                    throw new Notice("Sign-in was not completed. You can keep working offline.");
                return u;
            }catch(IOException ignored){if(ss.isClosed())break;}
        }
        throw new Notice("Sign-in expired or was cancelled. Tap Continue with ChatGPT to try again.");
    }
    private void login(int i,int ticket)throws Exception{
        JSONObject p=i<0?new JSONObject():profiles().getJSONObject(i);
        String state=random(),nonce=random(),verifier=random();
        String challenge=url64(MessageDigest.getInstance("SHA-256").digest(bytes(verifier)));
        String redirect; Uri result;
        try(ServerSocket ss=new ServerSocket(0,5,InetAddress.getByName("127.0.0.1"))){
            receiver=ss;
            String host="127.0.0.1:"+ss.getLocalPort();
            redirect="http://"+host+"/auth/callback";
            String url=ISSUER+"/api/accounts/authorize?"+form(
                "client_id",p.optString("client",DYNAMIC),"agent_name_hint",i<0?"Optimal":null,
                "ext_agent_host_id",db.getString("host"),"response_type","code",
                "redirect_uri",redirect,"scope",SCOPE,"resource",API,"state",state,"nonce",nonce,
                "code_challenge_method","S256","code_challenge",challenge,
                "login_hint",p.optString("email",null),"id_token_hint",p.optString("id_token",null));
            if(ticket!=version.get())return;
            open(url);result=callback(ss,host,state,ticket);
        } finally{receiver=null;}
        String issued=result.getQueryParameter("client_id");
        if(i<0){
            if(issued==null||issued.trim().isEmpty()||issued.length()>512||issued.equals(DYNAMIC))throw new SecurityException();
            for(int k=0;k<profiles().length();k++)
                if(issued.equals(profiles().getJSONObject(k).optString("client")))throw new Notice("Select the saved account to reconnect it.");
            i=profiles().length();profiles().put(p.put("client",issued));save();
        }else if(issued!=null&&!issued.equals(p.getString("client")))throw new SecurityException();
        String client=p.getString("client");
        JSONObject tokens=new JSONObject(net.request(TOKEN,null,form("grant_type","authorization_code",
            "client_id",client,"code",result.getQueryParameter("code"),"code_verifier",verifier,
            "redirect_uri",redirect,"resource",API),false));
        JSONArray keys=new JSONObject(net.request(ISSUER+"/.well-known/jwks.json",null,null,false)).getJSONArray("keys");
        JSONObject identity=claims(tokens.getString("id_token"),client,nonce,keys,now());
        if(p.has("sub")&&!p.getString("sub").equals(identity.getString("sub")))throw new SecurityException();
        if(ticket!=version.get())return;
        JSONObject next=new JSONObject().put("client",client).put("sub",identity.getString("sub"))
            .put("email",identity.optString("email",null));
        update(next,tokens);
        profiles().put(i,next);select(i);
    }
    private void select(int i)throws Exception{
        profiles().getJSONObject(i);
        db.put("selected",i);models=new JSONArray();save();
    }
    private void update(JSONObject p,JSONObject r)throws Exception{
        String scope=r.optString("scope",p.optString("scope",""));
        if(!granted(scope))throw new Notice("Enable ChatGPT plan usage during sign-in to use this feature.");
        if(!"Bearer".equalsIgnoreCase(r.optString("token_type","Bearer")))throw new SecurityException();
        String access=r.getString("access_token");long expires=now()+r.getLong("expires_in");
        if(access.isEmpty()||expires<=now())throw new SecurityException();
        p.put("scope",scope).put("access",access).put("expires",expires);
        for(String k:new String[]{"refresh_token","id_token"})if(!r.isNull(k))p.put(k,r.getString(k));
    }
    private String access()throws Exception{
        JSONObject p=current();
        if(p.optLong("expires")<now()+90){
            if(!p.has("refresh_token"))throw new Notice("Sign in again to request suggestions.");
            String form=form("grant_type","refresh_token","client_id",p.getString("client"),
                "refresh_token",p.getString("refresh_token"),"resource",API);
            try{update(p,new JSONObject(net.request(TOKEN,null,form,false)));save();}
            catch(HttpFailure ex){
                if(ex.code==400||ex.code==401){clear(p);throw new Notice("This connection has expired. Reconnect your account.");}
                throw ex;
            }
        }
        return p.getString("access");
    }
    private void clear(JSONObject p)throws Exception{
        for(String k:new String[]{"refresh_token","access","id_token","scope","expires"})p.remove(k);
        models=new JSONArray();save();
    }
    private void signOut()throws Exception{
        JSONObject p=current();
        try{
            if(p.has("refresh_token")){
                String data=form("token",p.getString("refresh_token"),"token_type_hint","refresh_token","client_id",p.getString("client"));
                for(int i=0;i<2;i++)try{net.request(REVOKE,null,data,false);break;}
                catch(Exception ex){if(i==1)throw new Notice("Signed out on this phone. Couldn’t confirm revocation. Review access in ChatGPT.");}
            }
        }finally{clear(p);}
    }
    private void discover()throws Exception{
        JSONArray list=new JSONObject(net.request(API+"/models",access(),null,false)).getJSONArray("models");
        models=new JSONArray();
        for(int i=0;i<list.length();i++){
            JSONObject item=list.getJSONObject(i);
            if(!"list".equals(item.optString("visibility")))continue;
            JSONArray modes=item.optJSONArray("input_modalities");
            if(modes!=null&&modes.length()>0&&!modes.toString().contains("\"image\""))continue;
            String slug=item.getString("slug");
            models.put(new JSONObject().put("slug",slug).put("display",item.optString("display_name",slug)));
        }
        if(models.length()==0)throw new Notice("No image model available for this account. Try another account or work offline.");
    }
    private String analyze(JSONObject data)throws Exception{
        String model=data.getString("model");
        for(int i=0;i<models.length();i++)if(model.equals(models.getJSONObject(i).getString("slug")))
            return net.request(API+"/responses",access(),imageRequest(model,data.getString("jpeg")),true);
        throw new Notice("Refresh your model list and choose an image model.");
    }
    private void respond(String op,String message,String result,int ticket){
        try{
            JSONArray labels=new JSONArray();
            if(db!=null)for(int i=0;i<profiles().length();i++){
                JSONObject p=profiles().getJSONObject(i);
                labels.put(new JSONObject().put("email",p.optString("email","Account "+(i+1))).put("connected",p.has("access")));
            }
            JSONObject packet=new JSONObject().put("type",op).put("message",message).put("result",result)
                .put("selected",db==null?-1:db.optInt("selected",-1)).put("models",models).put("accounts",labels);
            String js="window.dispatchEvent(new CustomEvent('plan-result',{detail:JSON.parse("+JSONObject.quote(packet.toString())+")}))";
            web.post(()->{if(!closed&&ticket==version.get())web.evaluateJavascript(js,null);});
        }catch(Exception ignored){}
    }
    private void stop(){
        version.incrementAndGet();ServerSocket s=receiver;
        if(s!=null)try{s.close();}catch(IOException ignored){}
        net.cancel();
    }
    void close(){closed=true;stop();worker.shutdownNow();}
    @JavascriptInterface public void command(String op,String payload){
        if(closed||op==null||payload==null||payload.length()>2250000)return;
        if("cancel".equals(op)||"signOut".equals(op))stop();
        final int ticket=version.get();
        worker.execute(()->{
            if(closed||ticket!=version.get())return;
            String result=null,message=null;
            try{
                JSONObject data=new JSONObject(payload);
                if(!op.equals("usage")&&!op.equals("cancel"))load();
                switch(op){
                    case "status":case "cancel":break;
                    case "login":login(data.getInt("index"),ticket);break;
                    case "usage":open("https://chatgpt.com/settings/usage");break;
                    case "select":select(data.getInt("index"));break;
                    case "signOut":signOut();break;
                    case "models":discover();break;
                    case "analyze":result=analyze(data);break;
                    default:return;
                }
            }catch(Notice ex){message=ex.getMessage();}
            catch(SecurityException ex){message="Could not verify this ChatGPT account. Try signing in again.";}
            catch(Exception ex){message="Couldn’t connect. Check your browser and network or continue offline.";}
            respond(op,message,result,ticket);
        });
    }
}
