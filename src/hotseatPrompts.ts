export interface HotseatPrompt {
  group: 'LEARN' | 'UNLEARN' | 'GET_TO_KNOW'
  text: string
}

export const HOTSEAT_PROMPTS: HotseatPrompt[] = [
  { group: 'LEARN', text: "What is one thing you'd love to learn from {about}?" },
  { group: 'LEARN', text: "What does {about} do really well that you've quietly copied or admired?" },
  { group: 'LEARN', text: "What's the best advice you've picked up from {about}, even indirectly?" },
  { group: 'LEARN', text: "What's one thing {about} knows about our craft that most people overlook?" },
  { group: 'UNLEARN', text: "What's one thing you'd gently challenge or approach differently from how {about} does it?" },
  { group: 'UNLEARN', text: "If {about} could unlearn one work habit and replace it with a better one, what would you suggest, kindly?" },
  { group: 'UNLEARN', text: "What's one habit {about} has that you'd love to unlearn from your own routine?" },
  { group: 'GET_TO_KNOW', text: "What do you think was {about}'s first job?" },
  { group: 'GET_TO_KNOW', text: "What do you think {about} is secretly really good at outside work?" },
  { group: 'GET_TO_KNOW', text: "What's one thing you'd like to ask {about} that you've never had the chance to?" },
  { group: 'GET_TO_KNOW', text: "Describe {about} in three words." },
  { group: 'GET_TO_KNOW', text: "What does {about} do to unwind after a tough week?" },
]
