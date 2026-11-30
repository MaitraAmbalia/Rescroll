# X Bookmark Exporter

1. In Chrome, open `chrome://extensions` and turn on **Developer mode**. In Edge, use `edge://extensions`.
2. Click **Load unpacked** and select this folder, `A:\bookmark\extensions\x-bookmark-exporter`.
3. Open [X History](https://x.com/i/history) while signed in and select **Bookmarks**. Click the extension in the browser toolbar, then click **Scan bookmarks**.
4. Keep the tab open. When the scan finishes, click **Download CSV** in the on-page panel. **Stop scan** makes the bookmarks collected so far available to download.

The CSV includes the post URL, source, post ID, author handle, visible post text, and post timestamp. The timestamp is when the post was published. The scanner removes duplicate post IDs and collects what X renders in the main Bookmarks timeline. It can only export posts the page loads during the scan, and long posts may contain just the displayed excerpt. Opening the CSV as an import and setting `external_id` to text preserves every digit in spreadsheet apps.

The extension uses your existing browser session. It reads the Bookmarks page after you click **Scan bookmarks** and writes the CSV to your device. It needs no API key.

If the extension is already installed, click **Reload** on its card in the browser's extensions page, then refresh the X History tab.

To use the current Bookmark backend, take the CSV’s `url` column and pass it as newline-separated text to [the URL import endpoint](../../docs/API.md), in batches of up to 1,000. The API currently accepts URL text and WhatsApp exports.
