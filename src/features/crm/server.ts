import "server-only";

export { notifyLeadEntry } from "./server/notify-lead";
export {
  getLead,
  getMyAvailability,
  getSlaMinutes,
  listAssignableMarketing,
  listDistribution,
  listDuplicates,
  listLeads,
  listMerges,
  mergedTarget,
  listMyAgenda,
  listWaTemplates,
} from "./queries";
