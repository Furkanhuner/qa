import { z } from "zod";

/**
 * Element inventory (Analyzer output — Section 3, module 1).
 *
 * `selector` is the canonical selector the Analyzer computed for the
 * element — it is the ONLY value the Planner is allowed to pick from
 * (Section 9, invariant 1: the AI never invents selectors).
 */

export const InventoryElementSchema = z.object({
  selector: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  placeholder: z.string().optional(),
  text: z.string().optional(),
  tag: z.string().optional(),
  visible: z.boolean(),
  enabled: z.boolean(),
});
export type InventoryElement = z.infer<typeof InventoryElementSchema>;

/**
 * `element_inventories` DB row.
 */
export const ElementInventorySchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  url: z.string(),
  elements: z.array(InventoryElementSchema),
  captured_at: z.string(),
});
export type ElementInventory = z.infer<typeof ElementInventorySchema>;
