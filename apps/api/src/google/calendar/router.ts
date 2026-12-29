import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { enforceRateLimit, protectedProcedure, router } from "../../trpc";
import { googleCookie } from "../routes";
import type { GoogleCalendarService } from "./service";

const isTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};
const spaceInput = z.object({ spaceId: z.string() });

export function googleCalendarRouter(
  service: GoogleCalendarService | undefined,
  checkSpaceAccess: (spaceId: string, userId: string) => Promise<void>,
) {
  const requireService = () => {
    if (!service)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Google Calendar is turned off on this server.",
      });
    return service;
  };

  return router({
    /** Null when the server owner did not turn the feature on. */
    status: protectedProcedure
      .input(spaceInput)
      .query(async ({ ctx, input }) => {
        if (!service) return null;
        await checkSpaceAccess(input.spaceId, ctx.user.id);
        return service.status(input.spaceId, ctx.user.id);
      }),
    connect: protectedProcedure
      .input(spaceInput.extend({ timeZone: z.string().refine(isTimeZone) }))
      .use(enforceRateLimit("googleAuth"))
      .mutation(async ({ ctx, input }) => {
        await checkSpaceAccess(input.spaceId, ctx.user.id);
        if (!ctx.setCookie)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Connect Google Calendar over HTTP.",
          });
        const flow = await requireService().begin({
          ...input,
          userId: ctx.user.id,
          origin: ctx.origin,
        });
        // Only this browser can finish the connection.
        ctx.setCookie(googleCookie(flow.appUrl, flow.id, flow.cookie, 600));
        return { url: flow.url };
      }),
    disconnect: protectedProcedure
      .input(spaceInput)
      .mutation(async ({ ctx, input }) => {
        await requireService().disconnect(input.spaceId, ctx.user.id);
        return { success: true };
      }),
  });
}
