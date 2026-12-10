import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ChoiceCardGroup } from '../choiceCardGroup'

const OPTIONS = [
  {
    value: 'in_person',
    label: '対面で受け取る',
    description: '直接お渡しします',
  },
  { value: 'locker', label: '宅配ボックス' },
  { value: 'doorstep', label: '玄関前', disabled: true },
] as const

type Value = (typeof OPTIONS)[number]['value']

const setup = (value: Value = 'in_person') => {
  const onChange = vi.fn<(v: Value) => void>()
  render(
    <ChoiceCardGroup<Value>
      legend='受け取り方法を選んでください'
      options={OPTIONS}
      value={value}
      onChange={onChange}
    />
  )
  return onChange
}

describe('ChoiceCardGroup', () => {
  it('見出し付きのラジオボタンの組として読める', () => {
    setup()
    expect(
      screen.getByRole('group', { name: '受け取り方法を選んでください' })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
  })

  it('value の選択肢だけが選ばれている', () => {
    setup('locker')
    const radio = (name: RegExp) =>
      screen.getByRole<HTMLInputElement>('radio', { name })
    expect(radio(/宅配ボックス/).checked).toBe(true)
    expect(radio(/対面/).checked).toBe(false)
  })

  it('説明も選択肢の名前に含まれる', () => {
    setup()
    expect(
      screen.getByRole('radio', { name: /対面で受け取る.*直接お渡しします/ })
    ).toBeInTheDocument()
  })

  it('選ぶと、その値で onChange を呼ぶ', () => {
    const onChange = setup()
    fireEvent.click(screen.getByRole('radio', { name: /宅配ボックス/ }))
    expect(onChange).toHaveBeenCalledWith('locker')
  })

  it('同じ組のラジオボタンは同じ name を持つ（矢印キーで移れる）', () => {
    setup()
    const names = screen
      .getAllByRole('radio')
      .map((r) => r.getAttribute('name'))
    expect(new Set(names).size).toBe(1)
    expect(names[0]).toBeTruthy()
  })

  it('disabled の選択肢は選べない', () => {
    setup()
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: /玄関前/ }).disabled
    ).toBe(true)
  })

  it('status を渡すと、読み上げに伝わる 1 文を出す', () => {
    render(
      <ChoiceCardGroup
        legend='選ぶ'
        options={[{ value: 'a', label: 'A' }]}
        value='a'
        onChange={() => undefined}
        status='ドライバーに伝えました。'
      />
    )
    expect(screen.getByRole('status').textContent).toBe(
      'ドライバーに伝えました。'
    )
  })
})
