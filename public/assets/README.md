# Game art goes here

Put finished art in a folder named after its category, with the asset id as the file name:

    assets/char/char.body.head.front.png
    assets/equip/equip.hat.tricorn.front.png

Then list it in `manifest.json` in this folder:

    { "entries": [ { "id": "char.body.head.front", "file": "char/char.body.head.front.png" } ] }

Only the fields you give are changed; sizes, anchors and everything else come from the
built-in manifest (see the Asset Lab for every slot). Missing or broken files fall back
to placeholders, and the Asset Lab lists any problems.
