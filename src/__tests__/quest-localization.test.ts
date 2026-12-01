import { localizeQuest, type QuestInfo } from '@/lib/api/quest-service';

const seeded: QuestInfo = {
  uuid: 'q-1',
  title: 'Zehn Kniebeugen',
  description: 'Mach 10 saubere Kniebeugen.',
  titleEn: 'Ten squats',
  descriptionEn: 'Do 10 squats with good form.',
};

describe('localizeQuest', () => {
  it('keeps the German text in German mode', () => {
    expect(localizeQuest(seeded, 'de')).toEqual(seeded);
  });

  it('shows the English translation in English mode', () => {
    const quest = localizeQuest(seeded, 'en');
    expect(quest?.title).toBe('Ten squats');
    expect(quest?.description).toBe('Do 10 squats with good form.');
  });

  it('keeps the original text when a quest has no translation', () => {
    const suggestion: QuestInfo = { uuid: 'q-2', title: 'Mein Vorschlag', description: 'Text', titleEn: null };
    expect(localizeQuest(suggestion, 'en')).toEqual(suggestion);
  });

  it('passes null through', () => {
    expect(localizeQuest(null, 'en')).toBeNull();
  });
});
