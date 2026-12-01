const label = (value: string | undefined, fallback: string) => {
  const normalized = value?.trim()
  return normalized && normalized.length <= 60 ? normalized : fallback
}

export const productConfig = Object.freeze({
  productName: label(import.meta.env.VITE_PRODUCT_NAME, '수리수리마수리'),
  institutionName: label(import.meta.env.VITE_INSTITUTION_NAME, '성동구장애인종합복지관'),
  consoleLabel: label(import.meta.env.VITE_CONSOLE_LABEL, '기관 운영 콘솔'),
  operatorName: label(import.meta.env.VITE_OPERATOR_NAME, '기관 담당자'),
})
