import { test } from "node:test";
import assert from "node:assert/strict";
import { extractText, isPrivateAddress, assertPublicUrl } from "./scrape.js";

test("extractText keeps main content and drops noise", () => {
  const filler = "This is the real article body. ".repeat(20);
  const html = `<html><head><title> My Page </title><style>.x{}</style></head>
    <body><nav>MENU LINKS</nav><header>SITE HEADER</header>
    <article><h1>Heading</h1><p>${filler}</p><script>var secret=1</script></article>
    <footer>COPYRIGHT FOOTER</footer></body></html>`;
  const { title, text } = extractText(html);
  assert.equal(title, "My Page");
  assert.match(text, /real article body/);
  assert.doesNotMatch(text, /MENU LINKS|SITE HEADER|COPYRIGHT FOOTER|secret/);
});

test("isPrivateAddress flags internal ranges", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.5", "172.16.0.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "93.184.216.34", "2606:4700:4700::1111"]) {
    assert.equal(isPrivateAddress(ip), false, ip);
  }
});

test("assertPublicUrl rejects bad and internal URLs", async () => {
  await assert.rejects(() => assertPublicUrl("not a url"), /valid URL/);
  await assert.rejects(() => assertPublicUrl("ftp://example.com"), /http/);
  await assert.rejects(() => assertPublicUrl("http://127.0.0.1:5000"), /isn't allowed/);
  await assert.rejects(() => assertPublicUrl("http://169.254.169.254/latest/meta-data"), /isn't allowed/);
  await assert.rejects(() => assertPublicUrl("http://[::1]/"), /isn't allowed/);
});
