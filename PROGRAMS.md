# Local programs and ChatGPT limits

Open the agent workshop and try **Scorekeeper**. Tap the two team buttons, edit a name, then close the app and reopen it. A score and the history used by Undo round are saved with that tool. You can also ask ChatGPT for a tool, review it, install it and revise it later. Export all includes input values and program history. Keep exported data private.

A program block has a key, initial values and a view. Each control updates its own local store. This example adds two to the counter and appends the updated value to the chart.

```json
{"title":"Counter","place":"home","blocks":[
  {"type":"program","key":"tracker","init":{"count":0,"history":[]},
   "view":[
     {"type":"heading","text":["cat","Total ","$count"]},
     {"type":"button","label":"Add two","steps":[
       {"count":["+","$count",2]},
       {"history":["append","$history","$count"]}
     ]},
     {"type":"bars","label":"History","values":"$history"}
   ]}
]}
```

A button can use a single simultaneous set or an ordered array of steps. For bounded iteration use repeat and optionally until. A step may use $step. A group can switch screens with a show expression. An each view binds $index and $item. All state values are plain JSON. Program expressions can use named numeric app metrics. Native actions remain in the app's own supported action list. Programs cannot load external code or invoke arbitrary Android APIs.

## Cut planner

Open **Agent workshop → Try offline → Cut planner**. With a 35 cm repeat, requested cuts of 180 and 460 cm need six and fourteen repeats. The planner shows the two marks at 210 and 700 cm along the roll. Each requested length should already include any finishing allowance.

Add the tool to Design. Change the lengths, then tap **Preview · Set project length**. Check the old length and the proposed one. **Cancel** keeps the original project. **Apply to project** changes it. Use the editor’s top Undo arrow to reverse the edit. Changing the repeat will update the tool’s calculations.

## Functions and lists

Paste this into **Edit snippet JSON** for a shorter example. It uses the current repeat length in millimetres and a local centimetre input. You can try the formula in the workshop. The project button becomes available after installation.

```json
{"title":"Whole repeats","place":"home","blocks":[{
  "type":"program","key":"plan","init":{"cm":180},
  "functions":{
    "count":{"params":["size"],"body":["ceil",["/",["*",10,"$size"],"$mmH"]]},
    "total":{"params":[],"body":["let","n",["call","count","$cm"],["/",["*","$n","$mmH"],10]]}
  },
  "view":[
    {"type":"number","key":"cm","label":"Minimum length in cm"},
    {"type":"text","text":["cat",["call","count","$cm"]," repeats · ",["call","total"]," cm"]},
    {"type":"button","label":"Set length","disabled":["<=","$cm",0],
     "changes":[{"op":"brief","length":["call","total"]}]}
  ]
}]}
```

A function can read its parameters, program state and numeric metrics such as `$mmH`. Pass any loop variables as arguments. A `let` binding is visible only in its final expression. Every function must have a distinct name and can take up to eight arguments. Up to sixteen functions may call one another in any order, with no direct or indirect recursion.

| Expression | Result |
| --- | --- |
| `["map",["list",2,3],["*","$item",10]]` | `[20,30]` |
| `["filter",["list",2,3],[">","$item",2]]` | `[3]` |
| `["reduce",["list",2,3],0,["+","$acc","$item"]]` | `5` |
| `["scan",["list",2,3],0,["+","$acc","$item"]]` | `[2,5]` |

Each iteration binds `$item` and zero-based `$index`. A fold starts `$acc` at the seed. On an empty list, `reduce` returns the seed and `scan` returns an empty list. List operations process at most 400 entries. Each draw or button tap shares a calculation budget across all rows and functions. A failed calculation discards all pending writes for that tap.

## Project buttons

A program button chooses one of `set`, `steps` or `changes`. A `changes` button takes 1–32 project operations without iteration. Give each operation a fixed `op` name. Other fields are program expressions. For an array, use `["list",1,2]`. To pass a fixed pattern formula through unchanged, use `["literal",["+","x","y"]]`.

The button computes its proposal on the phone, checks it against the current project and opens a separate review. It never applies a change automatically. Revising a tool with ChatGPT shares its definition, including the defaults in `init`. Values you enter and the computed proposal stay local. **Export all** includes your saved inputs.

## Drawing a pattern and a weave

This one-time change makes a 128 × 128 checkerboard, then assigns a five-end twill to the dark checks. Paste the object into **Edit snippet JSON** and choose **Preview JSON**.

```json
{"title":"Checkerboard","changes":[
  {"op":"pattern","w":128,"h":128,"palette":["#203040","#bfa663"],
   "expr":["+",1,["%",["+",["floor",["/","x",16]],["floor",["/","y",16]]],2]]},
  {"op":"region","region":1,"draft":{"size":5,"expr":["<",["%",["+","x","y"],5],3]}}
]}
```

In a pattern, coordinates start at the top left. Return a region number starting at 1. Omit the palette to keep existing colors and bindings. Use `src` for the current pixel or `["sample",x,y]` for a wrapped coordinate in the original tile. A pattern must be first in the batch and clears edited lifts. A new palette also resets the region bindings. Review these changes before applying.

In a draft, coordinates start at the bottom left. The result is 1 for warp up or 0 for weft up. Choose a square size from 1 to 16. Draft formulas have no source artwork.

Both support zero-based `x`, `y`, dimensions `w` and `h`, arithmetic, positive modulo, comparisons, `if`, `and`, `or`, `not`, `min`, `max`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `hypot`, `sin` and `cos` in radians. Each formula can have 192 nodes and 20 levels. The number of nodes times the pixel count cannot exceed 36 million. Program functions can compute the arguments for a proposal. The drawing itself uses the numeric operations above.

## Using credits

For eligible personal accounts, open ChatGPT Settings → Usage. Review auto-purchase settings, the available balance and the setting allowing apps to use credits. For each app that should use credits, set its weekly limit to 100% and save. The permission applies across eligible apps at 100%. The app cannot grant this permission itself. You can return to the workshop after checking settings and retry a request manually. Model requests may use paid credits. No automatic retries or credit purchases are made by this app.

[OpenAI instructions](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)
