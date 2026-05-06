import asyncio
import sys

sys.path.insert(0, r'C:\Users\FGC\AppData\Roaming\Python\Python314\site-packages')

# Attempt to load from the generic notebooklm_mcp_server package
try:
    from notebooklm_mcp.api_client import NotebookLMClient
except ImportError as e:
    print(f"ImportError: {e}")
    sys.exit(1)

import json
import os

async def main():
    try:
        auth_file = os.path.expanduser(r'~/.notebooklm-mcp/auth.json')
        with open(auth_file, 'r') as f:
            auth_data = json.load(f)
        
        # Depending on the package shape, it might just need the object or a string
        api = NotebookLMClient(auth_data['cookies'])
        notebooks = api.list_notebooks()
        target_id = None
        for nb in notebooks:
            if "Conex" in nb.title:
                target_id = nb.id
                break
        
        if target_id:
            query_result = api.query(
                target_id,
                query_text="Quais as sugestões sobre grupos de botões, áreas editáveis, funções e timeline inspiradas no vMix UTC e Central Control?"
            )
            with open("notebook_content.txt", "w", encoding="utf-8") as out:
                out.write(query_result.get("answer", "No answer found"))
            print("Extracted query answer to notebook_content.txt")
        else:
            print("Target notebook not found limit")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
