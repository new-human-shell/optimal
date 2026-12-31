# Optimal 2.0.0

Optimal turns a drawing into a request for a woven sample. The default project is a 70 × 460 cm cotton wrap. The editor and six-step guide run on the phone. All size, yarn and draft choices remain provisional until a mill reviews them.

On first launch, Optimal opens **Angora Rabbit**, a tossed repeat of rabbits, carrots and timothy hay. Two 35 cm repeats span the 70 cm width of the 460 cm wrap. When you have a saved draft, Optimal reopens it. The same artwork is included as [a reusable PNG](assets/optimal-angora-repeat.png).

Open **Design → Samples and settings → Midnight Poms** for 36 little Pomeranians per 35 cm repeat. Tap **Woven cloth** to preview deep spruce and warm cream. To prepare a sample request, select **Make a wrap, step by step → Use current design**. Review the ZIP and recipient before sending.

## Try the new tools

Open the agent workshop and describe the change you want. Preview the returned feature before installing it. Use **My snippets** to manage or export saved features.

## Test a ChatGPT connection

1. From **Prepare → Ask AI for help**, choose a model. **Refresh sign-in** reloads the account and model list. **Test connection** sends a live test. You can also open the same test from **Talk to agent** in the top bar. If you are signed out, select **Connect agent → Continue with ChatGPT** first.
2. On Prepare, open **Manage usage and credits**. In the workshop, expand **ChatGPT · Account and usage → Manage usage**. Check the selected email. Only **Open ChatGPT** launches the Android app. No browser opens automatically. Check the active email there before reviewing limits or credit activity. **Copy link** copies a generic Usage URL with no account details. Adding an account keeps the existing selection until you switch it yourself.
3. Tap **Test connection** once. The app refreshes the model list, sends one random short code to the selected model and waits for a completed stream containing the expected answer. It sends no drawings or current prompt. This can use plan allowance or paid credits.
4. **Live reply verified** shows the selected model and time, plus token counts and a request ID when available. The test is never automatically retried. The result stays on this panel when you open **Manage usage**. Switching accounts or closing and reopening the workshop clears it.

The model reply reports no information about which balance paid for it. Use [ChatGPT Usage](https://chatgpt.com/settings/usage) to confirm it separately. For personal accounts, included usage must have run out, credit use must be enabled and Optimal’s limit must be 100%. Look for matching credit activity for Optimal. Concurrent usage and rounding can make a balance change inconclusive. Keep purchases and app permissions under your own control.

## Agent workshop

Choose **Apply with ChatGPT** to add a tool from a description. The app checks the reply before saving it. **Preview first** lets you try the result before installing it. Requests can use credits. A tool can add inputs, buttons, calculations and lists. It can only call actions the app supports. For a file list, choose a folder on your phone. The list stays local.

Open **My snippets** to edit a tool or use **Undo**. **Version history** keeps up to ten previous sets of tools on the device, depending on size and available space. **Export all** saves the current set and its values. Keep that file private. Use **Import** in the same app on another phone to restore it. The export omits older versions and sign-in details.

Tap **Connect agent**, choose **Continue with ChatGPT**, approve in the browser and return. Sign in separately on each device and in each app. Use a compatible ChatGPT plan and choose one of the models returned for that account. A request uses your plan limits and may consume credits.

Describe a change in the text box. Android voice typing works there too. Either ChatGPT button sends the request, a description of the app's capabilities, and the definition currently being revised or previewed. Saved control values, live metrics and other app records stay on the phone. An edited definition can include personal text you put in its labels. The response must pass a local schema check. Project edits and shortcuts that invoke app actions still require review. Preview inputs are for testing and reset on installation. Action buttons run only after installation and a tap.

**Edit the current design.** Ask for a concrete change, such as “Make this a 35 × 180 cm scarf, mirror the repeat and use 3/1 twill for region 1.” Review the indexed artwork and the woven estimate, field changes, crossing counts and float warnings. **Apply to project** updates the open design as one undoable step. The app checks the result against the preview. Use the editor’s top Undo arrow to restore the previous textile. Save a project copy to retain both versions. The editor clears existing manual lifts when changing the grid or moving the artwork. The preview shows how many lifts would be cleared.

Try **Pine scarf** offline on Ice Plum for a complete batch. You can set the brief, physical repeat, density or exact counts, warp and weft yarns, region colors and weave presets, custom lift matrices, individual crossings, flips, rotations, and straight, mirrored or staggered layouts. Region colors are for the artwork. The cloth view simulates the yarns. **Pocket study** builds a separate two-layer review from the edited source. Check the layer assignments in Wrap guide and use its mill files for double cloth. The original editor and its .optimal file retain the editable single-layer source.

**Change the interface.** Try **My studio controls** or ask “When connected, label the agent Studio, with Talk to Mei on a smaller second line.” Control changes are saved with your snippets and can depend on orientation or the current account connection. Original buttons retain their actions. Add a button block for a new shortcut. The app checks the saved settings and any controls currently visible. Project operations and permanent interface edits are separate requests.

You can also select an offline example or paste a definition under **Edit snippet JSON**. Change a snippet with **Edit**, review a new version and save it. Matching input keys retain their values. Leave a preview without saving to discard it.

**My snippets** applies changes in order. Move a snippet down to win a conflict, turn it off to reveal earlier settings, or reset the entire set. **Undo** exchanges the current set with its last saved snapshot, including saved values. It does not reverse actions you already took in the host app.

**Export all** saves a private UTF-8 JSON file with the order, definitions, enabled flags and local control values, including notes and lists. The file is unencrypted. It omits login credentials and other app data. On the second phone install the same app, choose **Import**, select the file and inspect the list before **Replace all**. A bundle can contain up to 150 snippets and 1.45 MB. Other apps' bundles are rejected. Use the app's separate data backup for your underlying records and projects.

The Android shell contains the interpreter and defines the available actions and settings. A model can design pixel art, add controls, calculate with live measurements and local input values, show conditional content, combine stored values in formulas, and call defined actions. New permissions, native capabilities and changes to the interpreter require an Android update.

An offline example that works in every app follows.

```json
{
  "title": "Weekly goal",
  "place": "home",
  "blocks": [
    {"type":"number","key":"weeklyTarget","label":"Goal","start":7},
    {"type":"stepper","key":"weeklyCount","label":"Completed","start":0},
    {"type":"meter","label":"This week","expr":"weeklyCount","max":["max",1,"weeklyTarget"]},
    {"type":"text","text":"All done!","when":[">=","weeklyCount","weeklyTarget"]},
    {"type":"button","label":"Start another week","set":{"weeklyCount":0}}
  ]
}
```

On Design, try **Sample budget**. Change the number of wraps and the price per square meter. The estimate adapts to the current project dimensions. **Color trials** changes your yarn preview when you tap an installed palette. Use the editor undo arrow to reverse design changes. The existing photo assistant is separate and shares a crop only on request.

## Wrap guide

On Design, choose **Make a wrap, step by step**. Tap **Try Angora Rabbit** for the built-in wrap, **Use current design** to work on your open project, or **Choose image** for a picture of your own. The guide also offers a pencil sketch and the Ice Plum practice design. You can share one picture from another Android app directly into Optimal. Indexed designs and saved projects go straight to the repeat.

1. **Prepare**. Choose Pencil for paper, Fabric for a cloth photograph or Artwork for a digital drawing. Adjust corners straightens the page. Keep a complete motif or tile inside the quadrilateral.
2. **Repeat**. Choose a motif or staggered rows for isolated drawings. For a textile photograph try a straight tile or mirrored edges. Tap Joins to see the seams. Adjust tracing, yarns, project name and finished size. For hand corrections, open the editor, then choose Wrap guide → Use current design. Your editor draft stays intact until you explicitly replace it.
3. **Weave**. Compare one layer with pocket weave. Each region selects which of two layers appears on top. Leave at least one visible region on each side. With two regions a tap swaps both. Flip the preview to check the reverse.
4. **Threads**. Tap the drawing to follow one crossing. Optimal reads the lift bitmap back and checks every crossing against the draft. Review any long thread runs or missing details with the technician.
5. **Mill files**. Save the ZIP or proceed directly to the email. Save a separate .optimal copy if you want to edit the source. Keep the ZIP for your chosen pocket draft.
6. **Email**. Choose English or Chinese. Review the recipient, text and attachment in your email app. The suggested contact has not confirmed a custom order. Optimal never sends mail or places orders automatically.

The mill ZIP contains a bilingual START-HERE.txt, specs.json, the indexed repeat, front and back previews, a region or layer-exchange TIFF and lift.bmp. It includes body.bmp for whole repeats across the width when within size limits. Up to 6.25 million crossings, draft.ada is an editable [AdaCAD](https://adacad.org/) project. Adapt the artwork for different loom settings instead of rescaling a binary lift plan.

Ice Plum uses a 1,200 × 960 single-layer grid or 2,400 × 1,920 double cloth. Other projects use their own grids. Pocket weave alternates two plain cloths in both directions and uses even pair counts to join the edges. The app records any resampling. Hand edits stay with the single-layer version. Check pocket sizes and ties separately from the combined chart’s float counts. The mill establishes actual yarns, sett, finishing and machine mapping. Check the safety of the finished wrap before carrying a baby.

**Artwork proofs** offers a Morris PNG for [WOVNS](https://www.wovns.com/specs) or a separate Jacquard request ZIP for [EE Exclusives](https://www.ee-exclusives.com/faq/). These services apply their own construction, so order a separate mill sample to test the wrap structure.

## Factory contacts

Open **Wrap guide → Factories**, the project menu or the mill files screen. Five contacts appear first. **Add more** reveals the other five. **Show fewer** keeps selected extras visible. Select shown adds all visible recipients. Clear all removes every selection. **Copy for Gmail** writes just the selected addresses, separated by commas and spaces. Paste into To, Cc or Bcc in Gmail. Use Bcc to keep addresses private. The picker does not change any email fields or initiate a message. Selections last for the current app session.

Each listing links to the supplier’s own website. Locations are contact locations. Confirm availability, weave, sample minimum and finished-product support. Some businesses supply fabric or coordinate production. The list contains public business contacts only.

## Optional AI

In Prepare, open **Ask AI for help**. For an eligible personal, locally running installation, use **Continue with ChatGPT**, approve in the system browser and return to Optimal. Pick an image-capable model. **Send crop for suggestions** sends a new JPEG of your crop, up to 900 pixels on the long edge, to OpenAI. This may consume plan usage or credits. Review the suggested crop, tracing and yarn colors, then apply or skip. The photo and suggestions stay separate from the loom calculations. For image generation, use **Share crop and prompt**, choose a separate image app and share its result back to Optimal.

Android Internet permission supports the optional native connection. Network loads are blocked inside the editor WebView. The native client uses PKCE and a temporary loopback callback. Android Keystore protects the key used to encrypt local account records. Sign out from the panel and use [Manage usage](https://chatgpt.com/settings/usage) to review access and limits. Review [plan usage eligibility](https://developers.openai.com/siwc/token-sharing-open-source/) before distributing a commercial version.

### Returning from the browser

During sign-in, Android keeps the local callback available with a temporary foreground service. The service starts before the browser opens. It ends after the exchange, cancellation or timeout. The listener accepts a return on this device only and waits up to ten minutes. The optional **Return to Optimal** button opens the app without passing it account data. You can also switch apps manually. The panel shows **ChatGPT connected** once the app verifies and saves the account.

- **Retry sign-in** continues an unfinished registration, including one from 1.2.1, with a fresh browser approval.
- **Enable plan access** requests plan permission for a signed-in account. Model discovery and inference require that permission.
- **Reload models** updates the model list. An unavailable catalog does not discard your account.
- **Copy details** copies a short step and diagnostic category. Never share an approval URL, browser code, password or token when reporting problems.

## Editor

1. In **Design**, choose **Open image** for a PNG, JPEG, WebP, a browser-renderable SVG, an 8-bit indexed TIFF, a 1-bit BMP draft or an Optimal project. For a generated image, request a flat, straight-on, seamless pattern on a plain background, with solid regions and no folds, simulated cloth texture, labels or mockup. For a paper drawing, use even lighting and crop away page edges.
2. Use **Reduce colors** for color art, **Ink on paper** for outlines, or **Three tones** for shading. Adjust cutoffs and remove small marks. Preview a tile, a mirrored tile or separated motifs. Staggered arrangements use even row counts. Use **Details** for finished-product and fiber targets.
3. In **Draw**, select a region. The pen and fill wrap around the edges. Pinch to zoom and use Move to pan. Tap the four squares to inspect the joins. Set the repeat dimensions under **Weave** separately from finished product dimensions.
4. In **Weave**, assign a preset or edit a binding for each region. A region is a weave selection. Only the two yarn colors in the yarn settings affect the thread preview. Select the grid count button for mill-specific ends, picks, physical size and the float warning threshold. The app measures floats across the repeat boundary. The maximum count is a design check. No material or finished-product performance is inferred.
5. **Inspect** shows each crossing. The front has end 1 on the left, pick 1 at the bottom and black for warp up. Back view mirrors accordingly. Flip lifts changes individual crossings. Project files keep these edits. Changing grid counts or transforming the layout clears them. Save an editable copy before trying alternatives.
6. **Export** lets you save a .optimal project, individual files, or a ZIP for the weaving technician. The ZIP includes a bilingual English/Chinese review sheet. Extract the ZIP before opening mill-sheet.html to display its images. The design and thread map are distinct indexed TIFFs. The lift BMP already includes the manual changes. For drafts of up to 6.25 million crossings, the AdaCAD export is available separately and included in the mill ZIP when space permits. SVG is included if the contour complexity permits. A mill must approve the yarns, density, finishing, selvedges, production controls and loom-specific format. This app does not generate a machine-specific production card.

Imports are flattened to editable regions. Keep the original art separately. The long edge is limited to 1,800 pixels during photographic separation and up to 3,000 pixels at layout. Native project files accept up to 9 million indexed artwork pixels, 8 regions and 12 million crossings. Large jobs can need considerable memory. Camera and shared pictures use local temporary storage. HEIC and HEIF depend on Android codec support. The most recent project is autosaved locally. Uninstalling removes that draft. Export a copy through Android's document picker.

## Original source history

The [original-history branch](https://github.com/new-human-shell/optimal/tree/original-history) preserves the exact Git commits through version 1.5.1. The `master` branch contains the same source trees under new commit IDs.

## Build and test

Use JDK 17+, Android SDK platform and build tools 35 or newer, Node.js 18+, Python 3 and zip. From the repository root run the following commands.

```sh
for test in engine project trace pack adacad sample yard ee photo letter assist; do node tests/$test.cjs; done
bash tests/export-buffer.sh
bash build.sh
```

A local build uses a local signing identity and cannot replace a build signed by the distribution service. A push of Android changes to `master` checks JavaScript syntax, builds the APK and uploads the sealed `optimal-release` package. Receipt-only changes skip that build. In **Actions → Optimal Android → Run workflow**, select the source branch to run the browser, engine, export and Android emulator suites alongside the build. Add `[regression]` or `[emulator]` to a push to request either suite individually.

The emulator runs synthetic offline protocol tests, checks the recipient clipboard, traces a pencil sketch, creates a pocket ZIP and stops at the Android chooser. For browser tests, set CHROME_PATH to Chrome and make playwright-core available to Node. Run node tests/connection.cjs, node tests/workshop.cjs, node tests/programs.cjs and node tests/ui.cjs. Browser checks include the clipboard contents, email and ZIP fields for custom art, and simulated AI settings. The isolated auth-device.sh test builds a disposable emulator-only package with synthetic responses. It exercises a 19-second background interval, real loopback callback, signature checks, model selection, a simulated connection check, simulated image suggestions and a full process restart. The published APK contains no fixture or test account. Actual account access and physical cameras require a separate device check. The publisher signs the release independently.

To release, use the optimal-release artifact of a successful build. Copy only the sealed optimal.cms and release.json into .github/optimal/ on the website repository's deploy/optimal branch. Verify the matching version, package, signer and download hashes reported there. Keep the editable source and test artifacts in this repository.

With playwright-core installed and CHROME_PATH set to a Chromium executable, run `node tests/workshop.cjs` to test proposal, revision, data isolation, a second browser profile, import and undo. The test uses a simulated account.

## Tools from chat

A tool can include a JavaScript function body in a `plugin` block. It gets a copy of its own saved data and the current event. It returns rows for the app to draw. Running code in a short-lived worker keeps it away from the page, Android bridge and account credentials. The app checks the first view before saving. Bad code leaves the old tool in place. Changes to app settings go through the app's own checks.

Choose a tool's location button to request approximate location, or its file button to pick a text file to read or save. Sharing opens the system chooser. Only use tools you trust with the data you give them. Use history to restore older tools. Restoring a tool cannot take back a file sent or saved outside the app. Adding a new Android capability that the app does not yet expose requires a new build.

## iPhone and iPad

The iOS app packages the same editor, sample weave, mill file generators, factory list and agent workshop as Android. Open an image or an .optimal document from Files, use the camera in Prepare, or choose Save and Share for exports. The current textile draft lives in Application Support. Workshop definitions, revision history and installed feature pages persist locally. The system Safari sheet handles ChatGPT account approval. Keychain stores the resulting credentials on this device. Feature pages have their own WebKit origins. DOM changes, standalone tools and textile edits use the shared workshop. Android system services are platform-specific.

To run in Xcode, install XcodeGen and run the following from the repository root.

```sh
python3 ios/prepare.py
xcodegen generate --spec ios/project.yml
open ios/Optimal.xcodeproj
```

iOS source pushes to `master` package the unsigned device archive under the `ios-build` release for family ad hoc signing. For the editor and workshop integration tests, use **Actions → Build Optimal for iOS → Run workflow** with **Simulator** selected. That run uploads the test results and leaves the release alone. Select `master` and clear **Simulator** to package and publish a device build manually.
