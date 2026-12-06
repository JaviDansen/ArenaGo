import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Controller, Get, Module, Req, type INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import supertest from "supertest";
import { buildTrustedProxy, configureTrustedProxy } from "../../src/config/trusted-proxy";
import { extractClientMetadata, sanitizeIpAddress } from "../../src/auth/client-metadata.util";
import type { AuthenticatedRequest } from "../../src/auth/session-auth.guard";
import { PasswordResetIpLimiter } from "../../src/auth/password-reset.service";

test("R1 proxy local ignora XFF por padrão e recusa confiança universal/contagem de saltos", () => {
  assert.equal(buildTrustedProxy(undefined), false); assert.equal(buildTrustedProxy(""), false);
  for (const raw of ["true", "1", "*", "0.0.0.0/0", "::/0", "private_ranges", "loopback", "10.0.0.1,", "1.2.3.4/33", "::1/129"]) {
    assert.throws(() => buildTrustedProxy(raw), /ARENAGO_TRUSTED_PROXY_CIDRS/);
  }
  const trust = buildTrustedProxy("10.22.0.0/24,2001:db8:1::/64"); assert.ok(trust);
  assert.equal(trust("10.22.0.8"), true); assert.equal(trust("::ffff:10.22.0.8"), true);
  assert.equal(trust("2001:db8:1::8"), true); assert.equal(trust("10.23.0.8"), false);
  assert.equal(trust("198.51.100.1"), false); assert.equal(trust("127.0.0.1"), false);
});

test("R2 IPv4 mapeado decimal/hexadecimal tem a mesma identidade e a mesma fronteira confiável", () => {
  const forms = ["127.0.0.1", "::ffff:127.0.0.1", "::FFFF:127.0.0.1", "::ffff:7f00:1",
    "::FFFF:7F00:0001", "0:0:0:0:0:ffff:127.0.0.1", "0000:0000:0000:0000:0000:FFFF:7F00:0001"];
  const trust = buildTrustedProxy("127.0.0.1/32"); assert.ok(trust);
  for (const address of forms) {
    assert.equal(sanitizeIpAddress(address), "127.0.0.1", address);
    assert.equal(trust(address), true, address);
  }
  for (const address of ["::ffff:c000:201", "::ffff:192.0.2.1", "2001:db8::7f00:1", "::7f00:1", "::ffff:not-ip"]) {
    assert.equal(trust(address), false, address);
  }
  assert.equal(sanitizeIpAddress("::ffff:127.000.0.1"), null);
  for (const entry of ["::ffff:127.0.0.1", "::FFFF:7F00:1", "::ffff:7f00:0/120", "::ffff:127.0.0.0/120"]) {
    const mappedAllowlist = buildTrustedProxy(entry); assert.ok(mappedAllowlist);
    assert.equal(mappedAllowlist("127.0.0.1"), true, entry);
    assert.equal(mappedAllowlist("::ffff:7f00:1"), true, entry);
    assert.equal(mappedAllowlist("192.0.2.1"), false, entry);
  }
  for (const entry of ["::ffff:0:0/96", "::ffff:0.0.0.0/96", "::ffff:7f00:0/80"]) {
    assert.throws(() => buildTrustedProxy(entry), /ARENAGO_TRUSTED_PROXY_CIDRS/);
  }
  const rates = new PasswordResetIpLimiter();
  for (let index = 0; index < 10; index++) {
    assert.equal(rates.allow(sanitizeIpAddress(forms[index % forms.length]), false, 1000), true);
  }
  assert.equal(rates.allow(sanitizeIpAddress("::FFFF:7F00:1"), false, 1000), false);
  assert.equal(rates.allow(sanitizeIpAddress("::ffff:c000:201"), false, 1000), true);
});

let limiter = new PasswordResetIpLimiter();
@Controller()
class ClientIpController {
  @Get("client") client(@Req() request: AuthenticatedRequest) {
    const ip = extractClientMetadata(request).ipAddress ?? null;
    return { ip, allowed: limiter.allow(ip) };
  }
}
@Module({ controllers: [ClientIpController] }) class HttpModule {}
let app: INestApplication;
before(async () => {
  app = await NestFactory.create(HttpModule, { logger: false });
  configureTrustedProxy(app.getHttpAdapter().getInstance(), {});
  await app.listen(0, "127.0.0.1");
});
after(async () => { await app?.close(); });

test("R1 proxy não confiável não pode forjar cliente por XFF/CF/True-Client-IP", async () => {
  configureTrustedProxy(app.getHttpAdapter().getInstance(), { ARENAGO_TRUSTED_PROXY_CIDRS: "203.0.113.0/24" });
  const response = await supertest(app.getHttpServer()).get("/client").set("X-Forwarded-For", "198.51.100.9")
    .set("CF-Connecting-IP", "198.51.100.8").set("True-Client-IP", "198.51.100.7");
  assert.equal(response.status, 200); assert.equal(response.body.ip, "127.0.0.1");
});
test("R1 fronteira confiável sintética resolve da direita e isola dois clientes sem aceitar prefixo forjado", async () => {
  // Loopback representa o ingresso apenas nesta simulação; não é uma allowlist do Render.
  configureTrustedProxy(app.getHttpAdapter().getInstance(), { ARENAGO_TRUSTED_PROXY_CIDRS: "127.0.0.1/32,203.0.113.0/24" });
  limiter = new PasswordResetIpLimiter();
  const get = (client: string, spoof = "192.0.2.8") => supertest(app.getHttpServer()).get("/client")
    .set("X-Forwarded-For", `${spoof}, ${client}, 203.0.113.10`);
  for (let index = 0; index < 10; index++) {
    const response = await get("198.51.100.1", `192.0.2.${index + 1}`);
    assert.equal(response.body.ip, "198.51.100.1"); assert.equal(response.body.allowed, true);
  }
  assert.equal((await get("198.51.100.1", "192.0.2.99")).body.allowed, false);
  const independent = await get("198.51.100.2");
  assert.equal(independent.body.ip, "198.51.100.2"); assert.equal(independent.body.allowed, true);
});
test("R1 caminho curto interrompe no primeiro IP não confiável, sem saltos fixos", async () => {
  const response = await supertest(app.getHttpServer()).get("/client")
    .set("X-Forwarded-For", "192.0.2.99,198.51.100.3");
  assert.equal(response.body.ip, "198.51.100.3");
  configureTrustedProxy(app.getHttpAdapter().getInstance(), {});
  assert.equal((await supertest(app.getHttpServer()).get("/client").set("X-Forwarded-For", "192.0.2.99")).body.ip, "127.0.0.1");
});
