// www.kura-works.net/api/contact へのフォーム送信を受けて、Kura Works の受信アドレスにメールで届ける。
// 送り先は公開リポジトリに書かないよう、Cloudflare の変数 TO_ADDRESS（秘密の値）で渡す。

const ALLOWED_ORIGINS = ["https://www.kura-works.net", "https://kura-works.pages.dev"];
const FROM = { email: "form@kura-works.net", name: "Kura Works お問い合わせフォーム" };
const KINDS = ["無料でサンプルを作ってほしい", "料金やプランについて聞きたい", "その他のご相談"];
const LIMITS = { kind: 40, company: 100, name: 60, email: 200, tel: 30, area: 100, url: 300, message: 2000 };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function clean(v, max) {
  return String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, error: "origin" }, 403);

    let raw;
    try {
      raw = await request.json();
    } catch {
      return json({ ok: false, error: "body" }, 400);
    }

    // 人には見えない欄に何か入っていたら、ロボットとみなして送ったふりだけする
    if (clean(raw.website, 200)) return json({ ok: true });

    const d = {};
    for (const [k, max] of Object.entries(LIMITS)) d[k] = clean(raw[k], max);
    if (!KINDS.includes(d.kind)) d.kind = "その他のご相談";
    // 件名・ヘッダーに入る値は1行にする
    for (const k of ["company", "name", "email", "tel"]) d[k] = d[k].replace(/\s*\n\s*/g, " ");

    if (!d.company || !d.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) {
      return json({ ok: false, error: "required" }, 400);
    }

    const lines = [
      `ご用件: ${d.kind}`,
      `屋号・会社名: ${d.company}`,
      `お名前: ${d.name}`,
      `メールアドレス: ${d.email}`,
      `電話番号: ${d.tel || "（なし）"}`,
      `地域・お仕事の内容: ${d.area || "（なし）"}`,
      `Instagram・ホームページ: ${d.url || "（なし）"}`,
      "",
      "ご相談内容:",
      d.message || "（なし）",
      "",
      "---",
      `送信日時: ${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}`,
      "このメールに返信すると、お客様のメールアドレスに届きます。",
    ];

    try {
      await env.EMAIL.send({
        to: env.TO_ADDRESS,
        from: FROM,
        replyTo: d.email,
        subject: `【Kura Works】${d.kind}：${d.company}（${d.name} 様）`,
        text: lines.join("\n"),
      });
    } catch (e) {
      console.error("send failed", e && (e.code || e.message));
      return json({ ok: false, error: "send" }, 502);
    }
    return json({ ok: true });
  },
};
