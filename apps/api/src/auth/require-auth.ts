import type { FastifyReply, FastifyRequest } from "fastify";

// @fastify/jwt already augments FastifyRequest with a non-optional `user`
// property (typed `string | object | Buffer` by default); redeclaring it
// directly on the "fastify" module would conflict. Declaration-merge onto
// @fastify/jwt's own FastifyJWT interface instead, per its README, to type
// both the signed payload and the shape we assign to `request.user` below.
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { id: string };
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const payload = await request.jwtVerify<{ sub: string }>();
    request.user = { id: payload.sub };
  } catch {
    reply.status(401).send({ error: "Unauthorized" });
  }
}
