package com.thedynamiclinker.optimal;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** A browser on top of the editor can otherwise put the loopback listener
 * in a frozen cached process. No OAuth material is passed in any Intent. */
public final class PlanLoginService extends Service {
    private static final String CHANNEL="optimal.browser.signin";
    private static final Object lock=new Object();
    private static int sequence;
    private static CompletableFuture<Boolean> waiting;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable expire=this::finish;

    // The caller runs on the account executor, while Optimal is still visible.
    static int start(Context app)throws Exception{
        int attempt;
        CompletableFuture<Boolean> ready=new CompletableFuture<>();
        synchronized(lock){
            attempt=++sequence;
            waiting=ready;
        }
        try{
            app.startForegroundService(new Intent(app,PlanLoginService.class).putExtra("attempt",attempt));
            if(!ready.get(10,TimeUnit.SECONDS))throw new IllegalStateException();
            return attempt;
        }catch(Exception e){
            end(app,attempt);
            throw new PlanProtocol.Notice("Android could not keep the sign-in active. Return to Optimal and try again.");
        }
    }

    static void end(Context app,int attempt){
        synchronized(lock){
            if(sequence!=attempt)return;
            waiting=null;
            app.stopService(new Intent(app,PlanLoginService.class));
        }
    }

    @Override public int onStartCommand(Intent intent,int flags,int startId){
        synchronized(lock){
            if(waiting==null||intent==null||intent.getIntExtra("attempt",-1)!=sequence){
                stopSelfResult(startId);
                return START_NOT_STICKY;
            }
            try{
                NotificationManager service=getSystemService(NotificationManager.class);
                service.createNotificationChannel(new NotificationChannel(CHANNEL,
                    "ChatGPT sign-in",NotificationManager.IMPORTANCE_LOW));
                PendingIntent open=PendingIntent.getActivity(this,0,
                    new Intent(this,MainActivity.class).setAction(Intent.ACTION_MAIN)
                        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),
                    PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
                Notification n=new Notification.Builder(this,CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_lock_lock)
                    .setContentTitle("Connecting Optimal to ChatGPT")
                    .setContentText("Finish in your browser, then tap to return to Optimal.")
                    .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
                    .setVisibility(Notification.VISIBILITY_PRIVATE).build();
                startForeground(403,n);
                handler.removeCallbacks(expire);
                // Independent backstop for a stalled network or a lost browser.
                handler.postDelayed(expire,12*60_000L);
                waiting.complete(true);
            }catch(RuntimeException denied){
                waiting.complete(false);
                finish();
            }
        }
        return START_NOT_STICKY;
    }

    private void finish(){stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
    @Override public void onDestroy(){handler.removeCallbacks(expire);super.onDestroy();}
    @Override public IBinder onBind(Intent intent){return null;}
}
