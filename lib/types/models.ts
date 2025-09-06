export interface Model {
  id: string
  name: string
  provider: string
  providerId: string
}

export const models: Model[] = [
     {
    id: 'gemini-2.0-flash',
    name: 'Omni 2.0', 
    provider: 'PATOOWORLD AI',
    providerId: 'google'
   },
   {
    id: 'gemini-2.5-flash',
    name: 'Omni 2.5', 
    provider: 'PATOOWORLD AI',
    providerId: 'google'
   },
]
