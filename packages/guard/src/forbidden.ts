/** 运营可在 config.guard.blacklist 追加；这里保存不可被模型绕开的基础越权承诺词。 */
export const builtinForbiddenTerms = [
  "guarantee refund",
  "will process your refund",
  "guaranteed",
  "保证退款",
  "已为您办理退款",
  "立即全额退款",
  "promise",
  "我们承诺",
];

export const commitmentPatterns = [
  /\bwe\s+will\s+(?:refund|process|approve)\b/iu,
  /\b(?:refund|approval)\s+is\s+guaranteed\b/iu,
  /\bwe\s+promise\b/iu,
  /(?:已办理|已为您办理|保证|承诺)(?:退款|处理|赔付)/u,
];
