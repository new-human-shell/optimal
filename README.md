# Original Optimal source history

The main branch reproduces the source trees from the first 16 app revisions. GitHub assigned new commit IDs during import. This archive preserves the original IDs, authors and timestamps through Optimal 1.5.1.

To inspect it from a clone of this repository, run

```sh
git show origin/original-history:optimal.bundle > optimal.bundle
echo '3ed8e3ce72e8cda3feb4261598cf4495515b27f262ddba174f311d3a6ebe8e5c  optimal.bundle' | sha256sum -c -
git bundle verify optimal.bundle
git clone -b main ./optimal.bundle original-optimal
```

The final original commit was `b47877dc5f22879f5422cd736910aad4f038c895`. Its tree matches the imported snapshot at [4f79b1c](https://github.com/new-human-shell/optimal/commit/4f79b1cc423643f3a55b645555404ec66517b925). Use [main](https://github.com/new-human-shell/optimal) for development.
