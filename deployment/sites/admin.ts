export const adminPage = String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>xctx.</title>
  <style>
    :root { color-scheme: light; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; color: #161616; background: #f4f4f4; font-size: 16px; }
    * { box-sizing: border-box; }
    body { margin: 0; }
    header { max-width: 920px; margin: 0 auto; padding: 2.5rem 1.25rem 1.5rem; border-bottom: 1px solid #d2d2d2; }
    .head-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
    h1 { margin: 0; font-size: 2rem; letter-spacing: -.08em; }
    .subtitle { margin: .4rem 0 0; color: #555; }
    .tagline { margin: 1.4rem 0 0; color: #333; }
    a { color: #202020; text-underline-offset: .2em; }
    main { max-width: 920px; margin: 0 auto; padding: .5rem 1.25rem 4rem; }
    section { padding: 1.5rem 0; border-bottom: 1px solid #d2d2d2; }
    h2 { margin: 0 0 .8rem; font-size: 1rem; letter-spacing: -.02em; }
    p { line-height: 1.5; }
    .muted { color: #666; font-size: .875rem; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .card { border: 1px solid #d2d2d2; background: #fff; padding: 1rem; min-width: 0; }
    label { display: block; margin: .85rem 0 .35rem; font-size: .875rem; }
    input, textarea, button { font: inherit; }
    input[type="text"], input[type="url"], input[type="file"], textarea { width: 100%; border: 1px solid #aaa; border-radius: 2px; background: #fff; color: #161616; padding: .65rem .7rem; }
    textarea { min-height: 8rem; resize: vertical; line-height: 1.45; }
    button { display: inline-flex; align-items: center; min-height: 2.75rem; margin-top: .8rem; padding: .65rem .9rem; border: 1px solid #161616; border-radius: 2px; background: #161616; color: #fff; cursor: pointer; }
    button.secondary { background: #fff; color: #161616; }
    button:disabled { opacity: .55; cursor: wait; }
    pre { max-height: 22rem; overflow: auto; padding: .8rem; background: #eee; border: 1px solid #ddd; white-space: pre-wrap; overflow-wrap: anywhere; font: .8125rem/1.5 ui-monospace, monospace; }
    .status-list { list-style: none; padding: 0; margin: .5rem 0 0; }
    .status-list li { display: flex; flex-wrap: wrap; gap: .4rem 1rem; justify-content: space-between; padding: .6rem 0; border-top: 1px solid #e0e0e0; }
    .tag { color: #555; }
    .notice { min-height: 1.5em; margin: .7rem 0 0; font-size: .875rem; color: #444; }
    .danger { border-color: #777; color: #333; background: transparent; }
    code { font-size: .9em; }
    @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } header { padding-top: 1.5rem; } .head-row { align-items: flex-start; } }
  </style>
</head>
<body>
  <header>
    <div class="head-row"><div><h1>xctx.</h1><p class="subtitle">The context layer for X.</p></div><a href="/signout-with-chatgpt?returnTo=%2F" target="_top">Sign out</a></div>
    <p class="tagline">Bring X into your AI's context.</p>
  </header>
  <main>
    <section aria-labelledby="provider-heading">
      <h2 id="provider-heading">Provider status</h2>
      <p class="muted">This panel looks up your imports. In ChatGPT, @xctx can also check public web sources for an exact post.</p>
      <ul id="providers" class="status-list"><li>Loading provider status…</li></ul>
      <p id="storage-summary" class="muted"></p>
    </section>
    <section aria-labelledby="tester-heading">
      <h2 id="tester-heading">Post URL tester</h2>
      <form id="test-post"><label for="test-url">X post URL</label><input id="test-url" name="url" type="url" inputmode="url" placeholder="https://x.com/name/status/123" required><button type="submit">Look up imported post</button></form>
      <p id="test-message" class="notice" role="status"></p><pre id="test-result" hidden></pre>
    </section>
    <section aria-labelledby="imports-heading">
      <h2 id="imports-heading">Private context imports</h2>
      <div class="grid">
        <form id="manual-post" class="card">
          <h2>Manual post</h2>
          <label for="post-url">Post URL</label><input id="post-url" name="url" type="url" required>
          <label for="post-author">Author name</label><input id="post-author" name="authorName" type="text" maxlength="256">
          <label for="post-username">Handle</label><input id="post-username" name="username" type="text" maxlength="15" placeholder="optional, without @">
          <label for="post-text">Post text</label><textarea id="post-text" name="text" maxlength="20000" required></textarea>
          <label for="post-quote">Quoted post text</label><textarea id="post-quote" name="quotedText" maxlength="20000"></textarea>
          <button type="submit">Import post</button><p class="notice" role="status"></p>
        </form>
        <form id="style-import" class="card">
          <h2>Personal writing style</h2>
          <p class="muted">Paste your style notes as Markdown. This context is sent to ChatGPT only when requested through a tool.</p>
          <label for="style-markdown">Style notes</label><textarea id="style-markdown" name="markdown" maxlength="40000" required></textarea>
          <button type="submit">Save style context</button><p class="notice" role="status"></p>
        </form>
        <form id="archive-import" class="card">
          <h2>Post archive</h2>
          <p class="muted">Import a JSON export or an uncompressed tweets.js file. The file is read locally in this page and sent only to this private Site.</p>
          <label for="archive-file">Archive file</label><input id="archive-file" name="file" type="file" accept=".json,.js,.txt,text/plain,application/json" required>
          <button type="submit">Import archive</button><p class="notice" role="status"></p>
        </form>
        <div class="card">
          <h2>Remove private context</h2>
          <p class="muted">Remove this signed-in account's imported posts, style notes, and archive from Site storage.</p>
          <button id="clear-data" class="secondary danger" type="button">Remove all imported context</button><p id="clear-message" class="notice" role="status"></p>
        </div>
      </div>
    </section>
    <section aria-labelledby="tools-heading">
      <h2 id="tools-heading">MCP tool inventory</h2>
      <ul id="tools" class="status-list"><li>Loading tools…</li></ul>
    </section>
    <section aria-labelledby="connection-heading">
      <h2 id="connection-heading">Deployment and plugin connection</h2>
      <p>Publish xctx as a private ChatGPT Site with the MCP capability. Sites creates its private plugin from the published <code>/mcp</code> endpoint. In ChatGPT, open <strong>Plugins → Personal → Created by you</strong> and install or connect xctx if it is not already available.</p>
      <p class="muted">No external paid provider or API key is configured. ChatGPT and Sites remain subject to their account features and usage limits.</p>
    </section>
  </main>
  <script>
    const $ = (selector) => document.querySelector(selector);
    const jsonFetch = async (path, options = {}) => {
      const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Request failed.');
      return result;
    };
    const showNotice = (element, message) => { element.textContent = message; };
    const formData = (form) => Object.fromEntries(new FormData(form).entries());
    async function refresh() {
      try {
        const state = await jsonFetch('/api/admin/state', { method: 'GET', headers: {} });
        $('#providers').replaceChildren(...state.providers.map((provider) => {
          const row = document.createElement('li');
          const name = document.createElement('span'); name.textContent = provider.name;
          const detail = document.createElement('span'); detail.className = 'tag'; detail.textContent = provider.enabled ? 'enabled' : 'disabled';
          row.append(name, detail); return row;
        }));
        $('#storage-summary').textContent = state.summary;
        $('#tools').replaceChildren(...state.tools.map((tool) => {
          const row = document.createElement('li');
          const name = document.createElement('span'); name.textContent = tool.name;
          const description = document.createElement('span'); description.className = 'tag'; description.textContent = tool.description;
          row.append(name, description); return row;
        }));
        if (state.styleMarkdown) $('#style-markdown').value = state.styleMarkdown;
      } catch (error) {
        $('#providers').textContent = 'Could not load private Site state.';
        $('#storage-summary').textContent = error.message;
      }
    }
    $('#test-post').addEventListener('submit', async (event) => {
      event.preventDefault(); const message = $('#test-message'); const output = $('#test-result'); output.hidden = true;
      try { const result = await jsonFetch('/api/admin/test-post', { method: 'POST', body: JSON.stringify({ url: $('#test-url').value }) }); output.textContent = JSON.stringify(result.post, null, 2); output.hidden = false; showNotice(message, 'Imported post found.'); }
      catch (error) { showNotice(message, error.message); }
    });
    $('#manual-post').addEventListener('submit', async (event) => {
      event.preventDefault(); const form = event.currentTarget; const message = form.querySelector('.notice');
      try { const input = formData(form); for (const key of ['authorName', 'username', 'quotedText']) if (!input[key]) delete input[key]; const result = await jsonFetch('/api/admin/import/manual-post', { method: 'POST', body: JSON.stringify(input) }); showNotice(message, 'Imported ' + result.url); form.reset(); await refresh(); }
      catch (error) { showNotice(message, error.message); }
    });
    $('#style-import').addEventListener('submit', async (event) => {
      event.preventDefault(); const form = event.currentTarget; const message = form.querySelector('.notice');
      try { await jsonFetch('/api/admin/style', { method: 'PUT', body: JSON.stringify({ markdown: $('#style-markdown').value }) }); showNotice(message, 'Style context saved.'); await refresh(); }
      catch (error) { showNotice(message, error.message); }
    });
    $('#archive-import').addEventListener('submit', async (event) => {
      event.preventDefault(); const form = event.currentTarget; const message = form.querySelector('.notice'); const file = $('#archive-file').files[0];
      if (!file) return;
      try { const text = await file.text(); const result = await jsonFetch('/api/admin/archive', { method: 'PUT', body: JSON.stringify({ filename: file.name, text }) }); showNotice(message, 'Imported ' + result.count + ' posts.'); form.reset(); await refresh(); }
      catch (error) { showNotice(message, error.message); }
    });
    $('#clear-data').addEventListener('click', async () => {
      if (!window.confirm('Remove all imported context for this account?')) return;
      try { const result = await jsonFetch('/api/admin/data', { method: 'DELETE', body: '{}' }); showNotice($('#clear-message'), result.message); await refresh(); }
      catch (error) { showNotice($('#clear-message'), error.message); }
    });
    refresh();
  </script>
</body>
</html>`;
