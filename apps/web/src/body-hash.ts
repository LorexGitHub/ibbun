// why: CloudFront origin access control makes Lambda reject an unsigned body, so it needs x-amz-content-sha256
export const withBodyHash =
  (send: typeof fetch, origin: string): typeof fetch =>
  async (input, init) => {
    const request = new Request(input, init);
    if (request.body === null || new URL(request.url).origin !== origin) return send(request);
    const digest = await crypto.subtle.digest("SHA-256", await request.clone().arrayBuffer());
    request.headers.set("x-amz-content-sha256", Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""));
    return send(request);
  };
