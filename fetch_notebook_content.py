import sys
import os
import json
from datetime import datetime

# Add the site-packages path to sys.path
site_packages = r"C:\Users\FGC\AppData\Roaming\Python\Python314\site-packages"
if site_packages not in sys.path:
    sys.path.append(site_packages)

try:
    from notebooklm_mcp.api_client import NotebookLMClient
    from notebooklm_mcp.auth import load_cached_tokens
except ImportError as e:
    print(f"Error importing libraries: {e}")
    sys.exit(1)

def main():
    print("Loading cached tokens...")
    tokens = load_cached_tokens()
    if not tokens:
        print("No cached tokens found. Please run 'notebooklm-mcp-auth' first.")
        sys.exit(1)

    print("Initializing client...")
    client = NotebookLMClient(cookies=tokens.cookies)

    print("Listing notebooks...")
    try:
        notebooks = client.list_notebooks()
    except Exception as e:
        print(f"Failed to list notebooks: {e}")
        sys.exit(1)

    if not notebooks:
        print("No notebooks found.")
        sys.exit(0)

    # Sort by modified_at (descending)
    # modified_at is a string ISO format or None
    def parse_date(nb):
        if nb.modified_at:
            try:
                return datetime.fromisoformat(nb.modified_at.replace("Z", "+00:00"))
            except ValueError:
                return datetime.min
        return datetime.min

    notebooks.sort(key=parse_date, reverse=True)

    target_notebook = notebooks[0]
    print(f"Target Notebook: {target_notebook.title} (ID: {target_notebook.id})")
    print(f"Last Modified: {target_notebook.modified_at}")
    print("-" * 50)

    all_content = []

    for source in target_notebook.sources:
        source_id = source['id']
        source_title = source['title']
        print(f"Fetching source: {source_title} ({source_id})...")
        
        try:
            source_data = client.get_source_fulltext(source_id)
            content = source_data.get('content', '')
            
            section = f"--- SOURCE: {source_title} ---\n{content}\n"
            all_content.append(section)
            print(f"  > Content length: {len(content)} chars")
        except Exception as e:
            print(f"  > Failed to fetch source: {e}")

    # Start Analysis Output
    print("\n" + "="*50)
    print("NOTEBOOK CONTENT START")
    print("="*50)
    print("\n".join(all_content))
    print("="*50)
    
if __name__ == "__main__":
    main()
