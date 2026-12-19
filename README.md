# Scroller

Small buttons that scroll any web page in Safari, so you can read manga and long pages hands-free. Made for iPad.

The buttons come from a Safari bookmark. The bookmark runs on the real page in your own Safari, so it works on sites that block other apps.

## Set it up (one time)

1. Open the Scroller address in Safari, for example `https://scroller-hw96.vercel.app`.
2. Tap **Copy bookmark**.
3. In Safari, tap **Share**, then **Add to Favorites**.
4. Touch and hold the new bookmark in the Favorites bar. Tap **Edit**. Name it **Scroller**. Delete the address and paste.

No Favorites bar? Open **Settings**, then **Apps**, then **Safari**. Turn on **Show Favorites Bar**.

You can also add the Scroller page to your Home Screen (**Share**, then **Add to Home Screen**). It keeps the setup steps close.

## Version

The start page shows the version (for example "Version 37"). The bar shows it in the settings, under the close button (for example "v37"). If the bar shows a lower number than the start page, your bookmark is old: copy it again. Each update raises the number by 1. To change it, edit `VERSION` near the top of `reader.js`, then run `node tools/make-userscript.js` to update the Userscripts version.

### Status panel

Open the settings (**⋯**) and tap the version (for example "v37") to show or hide the status panel. It shows what Scroller sees: which part of the page scrolls, the place on the page, how long the page has been stuck, images still loading, the next chapter link it found, and what Clean blocked, hid, and closed. If something goes wrong, take a screenshot with the panel open.

## Use it

1. Open a manga page in Safari.
2. Tap **Scroller** in the Favorites bar. A small bar shows on the left side, with **▲**, **▶**, and **▼**. In this compact bar, **▲** (yellow) and **▼** (green) are twice as tall, so they are easy to hit. With the settings open, they are normal size, so the whole bar fits on the screen. Above **▲**, with a wide gap, the purple **Next chapter** button goes to the next chapter at once, from any place in the chapter. If Scroller is playing, it keeps playing. Tap **⋯** at the top of the bar to show or hide the settings (all the other buttons below). To move the bar to the other side of the screen, tap **Left** (or **Right**) in the settings.
3. Tap **▶** to start. Tap **❚❚** to stop. You can also tap the page to pause or continue: a short tap on the half of the screen away from the bar. Taps on links and buttons of the site do their normal work. Tap **Tap** in the settings to turn this off.
4. Use **+ −** to change the speed, from 20 to 100,000 points per second (shown as 100k). Use **A+ A−** to change the size, from 10% to 400%.
5. Tap **▲** or **▼** to jump one screen up or down at once. These work while playing or stopped. The touch area of **▲**, **▶**, and **▼** is larger than the button you see, so a press that is a little off still counts and does not hit another button. To stop an accidental zoom of the page, a touch within 40 points of the bar does nothing on the page, and a touch on the page in the 0.4 seconds after a press on the bar does nothing. Hold **▲** or **▼** for more than 0.7 seconds to move fast: it gets faster the longer you hold, and stops when you let go. In Page mode it jumps screen after screen; in Scroll mode it scrolls. Holding stops at the top or bottom and does not go to the next chapter (tap **▼** at the bottom for that).
6. Tap the arrow button (**↓** or **↑**) to move down or up. This works in both modes.
7. Tap **✕** in the settings, or tap **Scroller** again, to remove the bar.

### Two modes

Tap the mode button (**Scroll** or **Page**) to change the mode.

- **Scroll:** the page moves smoothly. **+ −** change the speed.
- **Page:** the page jumps down one screen, then waits. **+ −** change the wait, from 0.05 to 60 seconds. The shortest waits are 0.05 and 0.1 seconds (about 20 and 10 jumps a second). Then the steps are 0.25 seconds up to 3 seconds, 0.5 seconds up to 6 seconds, and 1 second up to 12 seconds. Each jump keeps part of the screen in view, so the bottom of the last screen shows at the top of the new one. Set this with the **keep** setting on the bar (only in Page mode): **+ −** change it from 0% to 50%, in steps of 5%. It starts at 20%. If the site has a bar fixed to the top or bottom of the screen (for example a header), the jump uses only the part of the screen between those bars, so the kept part does not hide under the header. The jump is the same at every page size: Scroller measures how the browser gives element sizes when the size is not 100%, because Safari and Chrome differ.

Scroller remembers your mode, direction, speed, wait, and size on each site.

The page stops at the end (or at the top, when it moves up).

### Next chapter

When the page reaches the bottom, Scroller waits until the images near the screen have loaded (up to 6 seconds, and it shows "Waiting for images…"), then 1.5 seconds more. Then it goes to the next chapter by itself. It finds next chapter links, arrow icons, and buttons, including words in some other languages. It skips "Previous" and "Back" links. If it finds no link, it adds 1 to the chapter number in the page address (for example `chapter-02` becomes `chapter-03`, and `113` becomes `114`). It uses the number after a word like "chapter" or "ep", or else the last number. If that address does not exist, or the site sends you to another page, it stops and shows "No next chapter".

Tap **▼** at the bottom of a page to go to the next chapter at once. Tap **Next** on the bar to turn this off (the button then shows a line through it). It works only when the page moves down.

On most sites, the next chapter loads into the same page, and Scroller keeps running. Some sites add their images with their own code. On those sites, Scroller opens the next chapter as a new page. Tap **Scroller** once, and it starts playing. Scroller also opens a new page if the site does not answer in 15 seconds.

Scroller finds the end of a chapter when it pushes the page down and the page does not move for half a second. It does not use the page height, because Safari can give the height in other units when the size is not 100%. So a popup that holds the page in place also counts as the end. Scroller ignores hidden parts of the page, such as a hidden chapter menu, and image slider buttons that say "next".

Scroller gets the next chapter early, when 3 screens or less are left in this chapter. The change at the end is then quicker.

If a site picks the wrong link, turn **Next** off on that site.

### Clean: pop-ups and ads

While the bar is on the page, **Clean** (in the settings) works against ads. It is on at first. Scroller remembers the setting for each site.

- **Pop-ups:** it blocks new windows and tabs that the site's code opens. A new window for a page of the same site is allowed only just after you tap a button or link of the site. It also blocks the "tab-under" trick (a copy of the page opens in a new tab, and the old tab goes to an ad).
- **Clicks by code:** it blocks clicks that the site's code makes on links to other sites (also on a part inside a link, on a link that is not on the page, or from a hidden frame), and forms that the code sends to another site in a new tab.
- **Traps:** it removes invisible links that cover the page to catch your taps.
- **Back button trap:** some sites add copies of the page to the history, so **Back** stays on the page or goes to an ad. Clean does not let the site's code add copies of the page without your tap, and it blocks the move to the ad.
- **Ads in frames:** frames from other sites are locked (also frames that the site locked in a way that still lets pop-ups through). A tap inside an ad frame cannot open a pop-up or move the page to another site. Links inside other frames (for example a comments box) also do not open while Clean is on.
- **Redirects:** it blocks a move of the page to another site that you did not tap, and a page refresh tag that points to another site. The first needs a browser that has the Navigation API (recent Safari versions have it).
- **Boxes and requests:** it blocks "Allow notifications?" requests and alert boxes that do not come from your tap.
- **Accidental taps:** when you tap a link to another site (for example an ad that Clean did not find), Scroller asks first: **Open** or **Stay**. Links that pass you on to another site (for example `/out?url=...`) also ask first. If you do nothing, the question goes away after 10 seconds.
- **Ads in the page:** it hides ad frames and ad boxes, and ad bars fixed to the top or bottom of the screen. Many manga sites give their ad boxes random names, so Clean also looks for the label that ads must show ("Advertisement", "Sponsored", "광고", "広告" and more), for links marked as paid, for frames of other sites fixed to the screen, and for small boxes that look like a message but only link to other sites.
- **Fake "Next chapter" buttons:** Scroller never uses a link to another site, or a link that passes you on to one, as the next chapter.
- **Boxes that cover the page:** it taps their close button (for example "×", "Close", or "Skip"). If there is none and the box looks like an ad, it hides the box. Boxes that do not look like ads, such as a cookie notice, stay. A box that opens just after you tap a button of the site (for example a chapter menu) stays open.
- Turn **Clean** off if a site needs something that it hides or blocks. Everything comes back.

Limits: some sites check if their ads are hidden, and then show a "Turn off your ad blocker" message or stop the page. Turn Clean off on those sites. Clean cannot stop ads from loading (a Safari ad blocker app such as AdGuard or Wipr does that). The bookmark starts Clean only when you tap it, so a pop-up that the site set up before that can get through, and copies of the page that the site added to the history before that stay (then **Back** can need more than one tap, but it does not go to the ad). The Userscripts app version starts Clean when the page starts to load, so it catches more. A page that Safari opens without Scroller (before you tap the bookmark) is not protected. For more protection, also turn on **Block Pop-ups** in Settings, Apps, Safari.

### No tapping: the Userscripts app

A bookmark runs only when you tap it. With the free app **Userscripts** (App Store), the bar appears by itself on every page of the sites you choose:

1. Install **Userscripts** from the App Store. Open it once and follow its steps.
2. Open **Settings**, then **Apps**, then **Safari**, then **Extensions**. Turn on **Userscripts**, and allow it on your manga sites.
3. In Safari, open `https://scroller-hw96.vercel.app/scroller.user.js`. Tap the extensions button in the address bar, then **Userscripts**, then **Install**. If that does not show, use **Copy the Userscripts version** on the start page, make a new script in the app, and paste.
4. It works on manhwaread.com. For other sites, edit Scroller in the app and add a line like `// @match *://example.com/*` in the header.

The app version starts playing by itself only if it was playing when the last page closed (in the last 30 minutes). If you paused or closed the bar, the next page shows the bar and waits. The app can update the script from the address above, so you do not need to copy anything again. On those sites you do not need the bookmark. If you tap the bookmark there, it removes the bar.

### New page or refresh

A bookmark runs only on the page that is open. When Safari opens a new page, or you refresh, the bar goes away. Tap **Scroller** again. It starts playing at once, with the same mode, speed, direction, and size. Tap **❚❚** if you want to read without scrolling.

To check your bookmark, open `test.html` (for example `https://scroller-hw96.vercel.app/test.html`) and tap **Scroller**.

## Put it online

Any static host works. No build step.

- **Vercel:** import the `caligarn/Scroller` repository. No settings are needed.
- **GitHub Pages:** go to **Settings**, then **Pages**. Deploy from the branch, `/ (root)` folder.

## Files

- `reader.js`: the buttons and the scrolling. The start page makes the bookmark from this file.
- `index.html`: the start page, with the **Copy bookmark** button and the steps.
- `scroller.user.js`: the version for the Userscripts app. `tools/make-userscript.js` makes it from `reader.js`. Do not edit it by hand. It runs twice: when the page starts to load (only the Clean pop-up guard), and when the page is ready (the bar).
- `test.html`: a long page to test the bookmark.
- `manifest.webmanifest` and `icons/`: the Home Screen name and icon.
- `sw.js`: lets the start page open with no internet.
