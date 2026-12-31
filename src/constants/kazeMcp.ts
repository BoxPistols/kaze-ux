// 紹介ページと Storybook の両方に出すので、文をここに 1 つだけ置く

// AI が MCP を使わないときに、Cursor のルールへ写してもらう文
export const KAZE_MCP_CURSOR_RULE =
  'UI を書く前に kaze の get_component で部品の仕様を確かめ、書いた後に check_rule で禁止パターンに照合すること'

export const MCP_DIFFERENCES = [
  {
    name: 'MUI 公式の MCP',
    desc: 'MUI の文書とコード例を参照する。API キーがあれば、コードの生成もできる',
  },
  {
    name: 'Storybook 公式の MCP',
    desc: '動かしている Storybook のストーリーを検索・表示し、テストする',
  },
  {
    name: 'kaze MCP',
    desc: 'Kaze のトークン・部品仕様・禁止ルールを渡し、書いたコードを禁止パターンに照合する',
  },
] as const
