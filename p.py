import json

# qra l-file JSON
with open("export.geojson", "r", encoding="utf-8") as f:
    data = json.load(f)

# jbed names
names = [
    feature["properties"]["name"]
    for feature in data["features"]
    if "name" in feature["properties"]
]

# afficher
for name in names:
    print(name)