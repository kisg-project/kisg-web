import { z } from "zod";

export const metaRetrySchema = z.object({ id: z.uuid() });

export const metaFormProjectSchema = z.object({
  formId: z.string().regex(/^\d{1,30}$/),
  projectId: z.uuid().nullable(),
});
