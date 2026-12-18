export interface Prompt {
  key: string
  label: string
}

export const PROMPTS: Prompt[] = [
  {
    key: 'worst_day',
    label: 'The worst day at work I now laugh about',
  },
  {
    key: 'ignored_advice',
    label: 'Advice I ignored and regretted',
  },
  {
    key: 'tell_25',
    label: "What I'd tell my 25-year-old self",
  },
  {
    key: 'museum_tech',
    label: "Something cutting-edge when I started that's now a museum piece",
  },
  {
    key: 'best_mentor',
    label: 'The best boss or mentor I ever had',
  },
  {
    key: 'ask_veteran',
    label: 'Ask a Veteran: a question for the 20+ year folks',
  },
]
