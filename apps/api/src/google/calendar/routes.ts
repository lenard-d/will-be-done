import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { readCookie } from "../routes";
import type { GoogleCalendarService } from "./service";

const callbackQuery = z.object({
  state: z.string().regex(/^[\w-]{43}$/),
  code: z.string().min(1).max(4096).optional(),
});

export function googleCalendarRoutes(
  server: FastifyInstance,
  service: GoogleCalendarService,
) {
  server.get(
    "/api/auth/google/calendar/callback",
    { logLevel: "silent" },
    async (request, reply) => {
      reply.headers({
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
      });
      try {
        const { state, code } = callbackQuery.parse(request.query);
        const cookie = readCookie(request.headers.cookie, state) ?? "";
        return reply.redirect(await service.finish({ state, cookie, code }));
      } catch {
        return reply
          .code(400)
          .type("text/plain")
          .send(
            "Google Calendar could not be connected. Go back to Will Be Done and try again.",
          );
      }
    },
  );
}
