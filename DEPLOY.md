# Push to GitHub

1. Create an empty repo on GitHub: https://github.com/new
   - Name: `step-counter` (or anything you like)
   - **Public** (required for free GitHub Pages)
   - Do NOT add README, .gitignore, or license (we have them)

2. From this folder, run:

```
cd "C:\Users\Dud wala\Desktop\My_Codes\Step Counter"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

3. Enable Pages:
   - Repo -> Settings -> Pages
   - Source: **Deploy from a branch**
   - Branch: **main** / **(root)**
   - Save

4. Wait ~30-90 seconds. Your app will be at:
   `https://<you>.github.io/<repo>/`

5. On Android Chrome, open that URL and tap menu -> **Install app**.
