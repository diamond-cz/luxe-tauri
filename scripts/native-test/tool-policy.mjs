// 保存已取消事项的工具源码，不代表恢复构建、许可调查或运行授权。
export const AUDIT_TOOL_STATUS = "cancelled-source-archive";
export const AUDIT_CANCELLATION_CODE = "ERR_LUXE_AUDIT_CANCELLED";
export function rejectCancelledAuditExecution() {
  throw Object.assign(new Error("前端归属工具仅作已取消事项的源码存档；禁止启动观察器、构建或出包。"), {
    code: AUDIT_CANCELLATION_CODE,
  });
}
