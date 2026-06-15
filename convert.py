import os

INPUT_FOLDER = "agents"
OUTPUT_FOLDER = "markdown_agents"

# Création dossier output
os.makedirs(OUTPUT_FOLDER, exist_ok=True)

# Liste fichiers
files = os.listdir(INPUT_FOLDER)

for filename in files:

    # Ghir fichiers py
    if filename.endswith(".py"):

        py_path = os.path.join(INPUT_FOLDER, filename)

        # Lire contenu
        with open(py_path, "r", encoding="utf-8") as f:
            code = f.read()

        # Markdown content
        md_content = f"# {filename}"