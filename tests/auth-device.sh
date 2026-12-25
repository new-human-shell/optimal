#!/usr/bin/env bash
# Disposable Android emulator only. This builds ANOTHER package in a private
# scratch directory. No user account, external network, or release keys.
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_SERIAL="${ANDROID_SERIAL:-$(adb -e get-serialno)}"
if [[ ! $ANDROID_SERIAL =~ ^emulator-[0-9]+$ ]] ||
   ! adb shell getprop | grep -E '^\[ro\.(kernel|boot)\.qemu\]: \[1\]' >/dev/null; then
    echo 'Use an Android SDK emulator.' >&2
    exit 2
fi
app=com.thedynamiclinker.optimalfixture
temp=$(mktemp -d "${TMPDIR:-/tmp}/optimal-fixture.XXXXXXXX")
installed=false
cleanup() {
    if $installed; then adb uninstall "$app" >/dev/null || true; fi
    rm -rf -- "$temp"
}
trap cleanup EXIT
cp -R assets src res AndroidManifest.xml build.sh "$temp/"
cp tests/SignInFixture.java "$temp/src/com/thedynamiclinker/optimal/"
cd "$temp"
tag="OptimalAuthTest$$"
python3 - "$tag" <<'PY'
import pathlib,re,sys
base=pathlib.Path('src/com/thedynamiclinker/optimal')
manifest=pathlib.Path('AndroidManifest.xml')
for file in [manifest,*base.glob('*.java')]:
    file.write_text(file.read_text().replace('com.thedynamiclinker.optimal','com.thedynamiclinker.optimalfixture')
                    .replace('OptimalAuthTest',sys.argv[1]))

def stub(name,declaration,code):
    file=base/(name+'.java')
    source,n=re.subn('('+declaration+r'\s*throws\s+Exception\s*\{).*?^    \}',
                     lambda m:m.group(1)+'\n        '+code+'\n    }',file.read_text(),flags=re.M|re.S)
    if n!=1:raise RuntimeError('Fixture entry changed in '+name)
    file.write_text(source)

# Preserve the app's real main-thread handoff and replace only its browser launch.
client=base/'ChatAssistant.java'
source=client.read_text()
marker='if(owner==null||!resumed||owner.isFinishing()||owner.isDestroyed()||ticket!=version.get())return;'
assert source.count(marker)==1
source=source.replace(marker, 'android.util.Log.i("'+sys.argv[1]+'","usage-state signed="+signedIn+" expected-email="+"fixture@example.invalid".equals(email)+" resumed="+resumed+" attached="+(owner!=null)+" current="+(ticket==version.get()));'+marker)
if source.count('activity.startActivity(browser)')!=1:
    raise RuntimeError('Fixture browser entry changed')
client.write_text(source.replace('activity.startActivity(browser)','SignInFixture.open(activity,url)'))
stub('PlanProtocol',r'String\s+request\(String\s+endpoint,\s*String\s+access,\s*String\s+body,\s*boolean\s+events,\s*JSONObject\s+receipt\)',
     'return SignInFixture.request(endpoint,access,body,events);')
if '.openConnection(' in (base/'PlanProtocol.java').read_text():raise RuntimeError('Unexpected live transport in fixture')
# The accessibility tree need not include a dynamically appended WebView
# heading. Report only fixed test markers from the disposable app instead.
activity=base/'MainActivity.java'
entry='web.loadUrl(LocalAssets.HOME);'
source=activity.read_text()
if source.count(entry)!=1:raise RuntimeError('Fixture WebView entry changed')
probe='''web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface public void report(String stage){
                if(stage!=null && stage.matches("(passed|failed)-[a-z-]{1,32}"))
                    android.util.Log.i("FIXTURE_TAG",stage);
            }
        },"Fixture");
        '''.replace('FIXTURE_TAG',sys.argv[1])
activity.write_text(source.replace(entry,probe+entry))
index=pathlib.Path('assets/index.html')
index.write_text(index.read_text().replace('</body>', '<script src="fixture.js"></script></body>'))
PY

# Drive the real app controls in both processes.
cat > assets/fixture.js <<'JS'
(async()=>{
  const $=s=>document.querySelector(s);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const ready=s=>{const e=$(s);return e&&!e.disabled&&e.getClientRects().length&&$('#busy').hidden&&e};
  async function find(s){
    for(let n=0;n<480;n++){
      const node=ready(s);
      if(node)return node;
      await sleep(200);
    }
    throw Error('fixture timeout');
  }
  let stage='launch';
  try{
    const stored=!!localStorage.getItem('fixtureApplied');
    if(!stored){
      stage='workshop login';
      (await find('#loom-agent')).click();
      (await find('#ws-login')).click();
      stage='account check';
      await find('#ws-model');
      if(!$('#ws-account-box').open)$('#ws-account-name').click();
      (await find('#ws-test')).click();
      await find('#ws-receipt[data-result="passed"]');
      const ask=await find('#ws-ask');
      ask.value='Show two meters in a counter';
      ask.dispatchEvent(new Event('input'));
      (await find('#ws-send')).click();
      stage='workshop install';
      (await find('#ws-install')).click();
      (await find('.ws-step button:last-child')).click();
    }
    if((await find('.ws-step output')).textContent!=='3')throw Error('counter persistence');
    (await find('#panel [data-act="hello"]')).click();
    (await find('[data-guide="study"]')).click();
    (await find('.aiPane summary')).click();
    stage='connection';
    const analyze=await find('[data-ai="analyze"]');
    stage='prepare test';
    (await find('[data-ai="test"]')).click();
    await find('[data-ai="receipt"][data-result="passed"]');
    stage='analysis';
    const dismiss=ready('[data-ai="dismiss"]');if(dismiss)dismiss.click();
    analyze.click();
    const apply=await find('[data-ai="apply"]');
    stage='preview';
    if($('[data-ai="name"]').textContent!=='Fixture Plum')throw Error('unexpected suggestion');
    apply.click();
    stage='apply';
    const title=await find('#gtitle');
    if(title.value!=='Fixture Plum')throw Error('unexpected design');
    localStorage.setItem('fixtureApplied','yes');
    await sleep(750);
    window.Plan.command("usage","{}");
    Fixture.report(stored?'passed-restarted':'passed-initial');
  }catch(e){Fixture.report('failed-'+stage.replace(/ /g,'-'))}
})();
JS

unset OPTIMAL_KEYSTORE OPTIMAL_KEYSTORE_BASE64 OPTIMAL_KEY_ALIAS OPTIMAL_STORE_PASSWORD OPTIMAL_KEY_PASSWORD
HOME="$temp" UNSIGNED=0 COMPILE_SDK=35 BUILD_TOOLS=35.0.0 bash build.sh >/dev/null
adb install build/optimal.apk >/dev/null
installed=true
python3 - "$app" "$tag" <<'PY'
import re,sys,time,subprocess
app,tag=sys.argv[1:]

def adb(*args):
    return subprocess.check_output(['adb',*args],stderr=subprocess.DEVNULL,timeout=25).decode(errors='replace')

def launch():
    adb('shell','am','start','-W','-n',app+'/.MainActivity')

def markers():
    return adb('logcat','-d','-s',tag+':I','*:S')

def until(word,seconds=45):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        text=markers()
        failed=re.search('failed-[a-z-]+|loopback-failed',text)
        if failed:sys.exit('Auth fixture: '+failed.group())
        if word in text:
            print('Auth fixture:',word,flush=True);return
        time.sleep(.7)
    sys.exit('Timeout waiting for '+word)

def verify_usage():
    for i in range(10):
        time.sleep(.45)
        try:
            adb('shell','uiautomator','dump','/data/local/tmp/usage-fixture.xml')
            xml=adb('exec-out','cat','/data/local/tmp/usage-fixture.xml')
        except subprocess.SubprocessError:continue
        print("Usage dialog markers: title=", 'Check ChatGPT usage' in xml, "email=", 'fixture@example.invalid' in xml, "package=", 'package="'+app+'"' in xml, "Chrome=", 'com.android.chrome' in xml, "sample=", 'Angora Rabbit' in xml, flush=True)
        if ('Check ChatGPT usage' in xml and 'fixture@example.invalid' in xml
            and 'package="'+app+'"' in xml and 'com.android.chrome' not in xml):
            adb('shell','rm','-f','/data/local/tmp/usage-fixture.xml')
            adb('shell','input','keyevent','BACK')
            print('Selected account shown in-app without opening browser',flush=True)
            return
    print([line.split('usage-state ')[-1][:130] for line in markers().splitlines() if 'usage-state ' in line], flush=True)
    sys.exit('Missing local usage dialog for signed-in fixture')

def run():
    launch()
    until('settings-open')
    time.sleep(4)
    screen=adb('shell','dumpsys','activity','activities')
    if not any('com.android.settings' in line and 'resumedactivity' in line.lower() for line in screen.splitlines()):
        sys.exit('Settings did not take foreground')
    services=adb('shell','dumpsys','activity','services',app)
    if 'PlanLoginService' not in services or 'isForeground=true' not in services:
        sys.exit('No foreground login service during browser approval')
    until('loopback-ok')
    until('grant-ok')
    until('identity-issued')
    launch()
    until('initial-session')
    until('check-ok')
    until('extension-ok')
    until('analyze-ok')
    until('passed-initial')
    verify_usage()
    adb('shell','am','force-stop',app)
    launch()
    until('reopened-session')
    until('passed-restarted')
    verify_usage()
    if markers().count('settings-open')!=1:sys.exit('Unexpected second sign-in')
    print('Android fixture passed: background approval, nonce and PKCE, model list, installed counter, photo analysis, restart and saved connection.')
run()
PY
