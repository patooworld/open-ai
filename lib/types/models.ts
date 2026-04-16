export interface Model {
  id: string
  name: string
  provider: string
  providerId: string
}

export const models: Model[] = [
   {
    id: 'gemini-2.5-flash',
    name: 'Omni', 
    provider: 'Google GenAI',
    providerId: 'google'
   },
]
