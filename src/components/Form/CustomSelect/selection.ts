/** 単一選択は値そのもの、複数選択は値の配列。配列かどうかで両者を見分ける */
export type SelectValue = string | number | string[] | number[]

export interface SelectOption {
  value: string | number
  label: string
}

/** 何も選ばれていないか。数値の 0 は選ばれた値として扱う */
export const isBlank = (value: SelectValue): boolean =>
  Array.isArray(value) ? value.length === 0 : value === '' || value == null

/** 解除したあとに残す値。必須の複数選択は、先に選んだ 1 件を残す */
export const valueAfterClear = (
  value: SelectValue,
  required: boolean
): SelectValue => {
  if (!Array.isArray(value)) return ''
  return required ? value.slice(0, 1) : []
}

/** 解除の操作で値が変わるか */
export const isClearable = (value: SelectValue, required: boolean): boolean => {
  if (Array.isArray(value)) return value.length > (required ? 1 : 0)
  return !required && !isBlank(value)
}

/** 欄に出す文字。選択肢に無い値は飛ばす */
export const labelsOf = (
  value: SelectValue,
  options: readonly SelectOption[]
): string =>
  (Array.isArray(value) ? value : [value])
    .flatMap((picked) => options.find((o) => o.value === picked)?.label ?? [])
    .join(', ')
