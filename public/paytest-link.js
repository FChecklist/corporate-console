// Temporary: a footer link to the Rs 1 test, shown only when the server says the test is on for this signed-in person (the owner).
fetch("/pay/test/state").then((r) => (r.ok ? r.json() : null)).then((j) => {
  if (!j || !j.on) return;
  const p = document.createElement("p"); p.className = "footerlinks";
  const a = document.createElement("a"); a.href = "/paytest"; a.textContent = "Rs 1 payment test";
  p.append(a); document.body.append(p);
}).catch(() => {});
