export const NO_REPEAT_BEFORE_CALL_NUMBER = 15;
export const NO_REPEAT_BEFORE_INDEX = NO_REPEAT_BEFORE_CALL_NUMBER - 1; // 14 (0-based)
export const MIN_GAP_BETWEEN_REPEATS = 5; // Minimum 5 transcripts strictly between two uses of the same name

const NAME_POOLS_BY_LANGUAGE: Record<string, string[]> = {
  'es-ES': [
    'Lucía', 'Pablo', 'Carmen', 'Alejandro', 'Marta', 'Javier',
    'Elena', 'David', 'Paula', 'Daniel', 'Sara', 'Adrián',
    'Raquel', 'Hugo', 'Alba', 'Sergio', 'Nuria', 'Marcos',
    'Beatriz', 'Álvaro', 'Irene', 'Rubén', 'Cristina', 'Iván',
    'Patricia', 'Jorge', 'Natalia', 'Óscar', 'Clara', 'Diego',
  ],
  'es-419': [
    'Sofía', 'Mateo', 'Valentina', 'Santiago', 'Camila', 'Sebastián',
    'Mariana', 'Nicolás', 'Gabriela', 'Andrés', 'Daniela', 'Emiliano',
    'Fernanda', 'Tomás', 'Isabella', 'Lucas', 'Andrea', 'Felipe',
    'Valeria', 'Joaquín', 'Carolina', 'Rodrigo', 'Paola', 'Martín',
    'Juliana', 'Gabriel', 'Renata', 'Esteban', 'Ximena', 'Mauricio',
  ],
  en: [
    'Emily', 'Daniel', 'Hannah', 'Michael', 'Claire', 'Nathan',
    'Rachel', 'David', 'Olivia', 'Ryan', 'Lauren', 'Samuel',
    'Grace', 'Matthew', 'Megan', 'Andrew', 'Sophie', 'Ethan',
    'Chloe', 'Benjamin', 'Natalie', 'Owen', 'Rebecca', 'Lucas',
    'Sarah', 'Liam', 'Emma', 'Caleb', 'Julia', 'Noah',
  ],
  ca: [
    'Laia', 'Marc', 'Júlia', 'Pol', 'Marta', 'Pau',
    'Carla', 'Oriol', 'Núria', 'Arnau', 'Aina', 'Jordi',
    'Clàudia', 'Roger', 'Mireia', 'Biel', 'Gemma', 'Gerard',
    'Berta', 'Enric', 'Anna', 'Ferran', 'Alba', 'Xavier',
  ],
  fr: [
    'Camille', 'Lucas', 'Chloé', 'Thomas', 'Léa', 'Antoine',
    'Manon', 'Nicolas', 'Sarah', 'Julien', 'Claire', 'Maxime',
    'Inès', 'Alexandre', 'Pauline', 'Hugo', 'Emma', 'Romain',
    'Juliette', 'Mathieu', 'Sophie', 'Baptiste', 'Laura', 'Adrien',
  ],
  de: [
    'Hannah', 'Lukas', 'Anna', 'Jonas', 'Laura', 'Maximilian',
    'Julia', 'Felix', 'Sophie', 'Leon', 'Marie', 'Tim',
    'Lena', 'Paul', 'Katharina', 'Niklas', 'Sarah', 'Philipp',
    'Lisa', 'Moritz', 'Clara', 'Tobias', 'Nina', 'Jan',
  ],
  it: [
    'Giulia', 'Marco', 'Chiara', 'Luca', 'Federica', 'Matteo',
    'Sara', 'Alessandro', 'Martina', 'Andrea', 'Elena', 'Davide',
    'Valentina', 'Simone', 'Francesca', 'Lorenzo', 'Silvia', 'Stefano',
    'Beatrice', 'Federico', 'Alessia', 'Gabriele', 'Elisa', 'Riccardo',
  ],
  'pt-BR': [
    'Beatriz', 'Gabriel', 'Mariana', 'Lucas', 'Camila', 'Matheus',
    'Larissa', 'Rafael', 'Juliana', 'Pedro', 'Fernanda', 'Bruno',
    'Amanda', 'Felipe', 'Carolina', 'Thiago', 'Patrícia', 'Gustavo',
    'Letícia', 'Rodrigo', 'Vanessa', 'Leonardo', 'Aline', 'Vinícius',
  ],
  'pt-PT': [
    'Inês', 'João', 'Mariana', 'Tiago', 'Beatriz', 'Diogo',
    'Ana', 'Pedro', 'Sofia', 'Miguel', 'Catarina', 'Nuno',
    'Rita', 'André', 'Joana', 'Rui', 'Mafalda', 'Duarte',
    'Leonor', 'Vasco', 'Francisca', 'Tomás', 'Sara', 'Gonçalo',
  ],
  nl: [
    'Emma', 'Daan', 'Sophie', 'Lucas', 'Julia', 'Bram',
    'Sanne', 'Sem', 'Lotte', 'Milan', 'Eva', 'Tim',
    'Anna', 'Thijs', 'Lisa', 'Lars', 'Noor', 'Jeroen',
    'Fleur', 'Bas', 'Mila', 'Ruben', 'Iris', 'Wouter',
  ],
  pl: [
    'Anna', 'Piotr', 'Katarzyna', 'Michał', 'Agnieszka', 'Paweł',
    'Magdalena', 'Tomasz', 'Karolina', 'Krzysztof', 'Marta', 'Marcin',
    'Natalia', 'Jakub', 'Joanna', 'Łukasz', 'Monika', 'Mateusz',
    'Aleksandra', 'Adam', 'Paulina', 'Kamil', 'Justyna', 'Marek',
  ],
  sv: [
    'Emma', 'Erik', 'Anna', 'Johan', 'Sara', 'Anders',
    'Maja', 'Lukas', 'Elin', 'Oscar', 'Hanna', 'Viktor',
    'Linnea', 'Filip', 'Sofia', 'Henrik', 'Klara', 'Gustav',
    'Julia', 'Martin', 'Astrid', 'Emil', 'Frida', 'Daniel',
  ],
  tr: [
    'Zeynep', 'Ahmet', 'Elif', 'Mehmet', 'Ayşe', 'Mustafa',
    'Fatma', 'Emre', 'Merve', 'Burak', 'Selin', 'Murat',
    'Ece', 'Can', 'Deniz', 'Kerem', 'Ceren', 'Hakan',
    'Buse', 'Serkan', 'İrem', 'Okan', 'Melis', 'Tolga',
  ],
  ru: [
    'Anna', 'Dmitry', 'Elena', 'Alexey', 'Maria', 'Sergey',
    'Olga', 'Andrey', 'Natalia', 'Ivan', 'Tatiana', 'Maxim',
    'Irina', 'Mikhail', 'Svetlana', 'Nikita', 'Ekaterina', 'Pavel',
    'Yulia', 'Roman', 'Daria', 'Anton', 'Ksenia', 'Victor',
  ],
  ar: [
    'Layla', 'Omar', 'Nour', 'Tariq', 'Salma', 'Karim',
    'Amira', 'Youssef', 'Hana', 'Zaid', 'Mariam', 'Rami',
    'Dina', 'Sami', 'Farah', 'Nabil', 'Lina', 'Hassan',
    'Yasmin', 'Fadi', 'Rana', 'Bilal', 'Nadia', 'Khaled',
  ],
  'zh-CN': [
    'Mei', 'Wei', 'Ling', 'Jun', 'Yan', 'Hao',
    'Xin', 'Chen', 'Jing', 'Ming', 'Fang', 'Lei',
    'Qian', 'Bo', 'Shu', 'Tao', 'Yue', 'Feng',
    'Rui', 'Jian', 'Lan', 'Yang', 'Na', 'Zhi',
  ],
  ja: [
    'Yuki', 'Haruto', 'Aoi', 'Ren', 'Hina', 'Sota',
    'Sakura', 'Kaito', 'Mei', 'Yuto', 'Rina', 'Daiki',
    'Mio', 'Takumi', 'Yui', 'Shota', 'Kana', 'Riku',
    'Nana', 'Kenta', 'Saki', 'Ryota', 'Emi', 'Kenji',
  ],
  ko: [
    'Jiyeon', 'Minjun', 'Seoyeon', 'Dohyun', 'Hana', 'Jiwon',
    'Yujin', 'Hyunwoo', 'Sujin', 'Junho', 'Minji', 'Taehyun',
    'Eunji', 'Sungmin', 'Chaeyoung', 'Jaehyun', 'Dahyun', 'Seungho',
    'Soyeon', 'Donghyun', 'Yeri', 'Jinho', 'Nayeon', 'Youngho',
  ],
  hi: [
    'Priya', 'Aarav', 'Ananya', 'Rohan', 'Neha', 'Vikram',
    'Pooja', 'Aditya', 'Kavya', 'Arjun', 'Sneha', 'Rahul',
    'Meera', 'Siddharth', 'Riya', 'Karan', 'Divya', 'Nikhil',
    'Aisha', 'Varun', 'Nisha', 'Dev', 'Tanvi', 'Manish',
  ],
};

export function normalizeNameKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function getNamePoolForLanguage(language?: string): string[] {
  const code = String(language || 'es-ES').trim();
  if (NAME_POOLS_BY_LANGUAGE[code]) {
    return NAME_POOLS_BY_LANGUAGE[code];
  }
  const base = code.split('-')[0].toLowerCase();
  if (base === 'es') return NAME_POOLS_BY_LANGUAGE['es-ES'];
  if (base === 'pt') return NAME_POOLS_BY_LANGUAGE['pt-BR'];
  if (base === 'zh') return NAME_POOLS_BY_LANGUAGE['zh-CN'];
  if (NAME_POOLS_BY_LANGUAGE[base]) {
    return NAME_POOLS_BY_LANGUAGE[base];
  }
  return NAME_POOLS_BY_LANGUAGE.en;
}

function pickRandom<T>(items: T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

/**
 * Plans `count` randomized caller/person names starting after `existingNames`.
 *
 * Guarantees:
 * - Calls #1 through #14 (0-based indices 0..13) NEVER repeat a name.
 * - Repeats are only allowed starting at Call #15 (0-based index >= 14).
 * - Whenever a name repeats, there are ALWAYS at least 5 transcripts strictly
 *   in between (index gap >= 6), so consecutive calls never share a name.
 */
export function planRandomCallNames(
  count: number,
  language?: string,
  existingNames: string[] = [],
  rng: () => number = Math.random
): string[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  const pool = getNamePoolForLanguage(language);
  const sequence: string[] = existingNames.map((n) => String(n || '').trim()).filter(Boolean);
  const planned: string[] = [];

  // Track usage counts and last index for balanced variety when repeats are allowed (call #15+)
  const useCount = new Map<string, number>();
  const lastIndex = new Map<string, number>();
  sequence.forEach((name, idx) => {
    const key = normalizeNameKey(name);
    if (!key) return;
    useCount.set(key, (useCount.get(key) || 0) + 1);
    lastIndex.set(key, idx);
  });

  for (let i = 0; i < safeCount; i++) {
    const pos = sequence.length;
    const recentWindowKeys = new Set(
      sequence.slice(Math.max(0, pos - MIN_GAP_BETWEEN_REPEATS), pos).map(normalizeNameKey)
    );

    let chosen: string;

    if (pos < NO_REPEAT_BEFORE_INDEX) {
      // Strictly NO repeats in transcripts #1..#14
      const unused = pool.filter((name) => !useCount.has(normalizeNameKey(name)));
      if (unused.length > 0) {
        chosen = pickRandom(unused, rng);
      } else {
        // Defensive fallback if existingNames somehow exhausted every pool name
        const nonRecent = pool.filter((name) => !recentWindowKeys.has(normalizeNameKey(name)));
        chosen = pickRandom(nonRecent.length > 0 ? nonRecent : pool, rng);
      }
    } else {
      // Transcript #15+: repeats are permitted ONLY with >= 5 transcripts strictly between
      const validPool = pool.filter((name) => !recentWindowKeys.has(normalizeNameKey(name)));
      const candidates = validPool.length > 0 ? validPool : pool;

      // Prefer never-used names first, then least-used names with sufficient gap, randomized within tier
      const unused = candidates.filter((name) => !useCount.has(normalizeNameKey(name)));
      if (unused.length > 0) {
        chosen = pickRandom(unused, rng);
      } else {
        const minUses = Math.min(...candidates.map((n) => useCount.get(normalizeNameKey(n)) || 0));
        const leastUsed = candidates.filter(
          (n) => (useCount.get(normalizeNameKey(n)) || 0) === minUses
        );
        chosen = pickRandom(leastUsed, rng);
      }
    }

    const chosenKey = normalizeNameKey(chosen);
    useCount.set(chosenKey, (useCount.get(chosenKey) || 0) + 1);
    lastIndex.set(chosenKey, pos);
    sequence.push(chosen);
    planned.push(chosen);
  }

  return planned;
}

/**
 * Picks a single randomized replacement name for regenerating call at 0-based `targetIndex`
 * inside `allNames`, preserving both the first-14-unique rule and the >= 5 transcripts gap rule
 * in both directions (before and after `targetIndex`), while changing away from the current name.
 */
export function pickSingleRandomName(
  targetIndex: number,
  allNames: string[],
  language?: string,
  rng: () => number = Math.random
): string {
  const pool = getNamePoolForLanguage(language);
  const forbiddenKeys = new Set<string>();

  // Avoid keeping the exact same name being regenerated
  if (allNames[targetIndex]) {
    forbiddenKeys.add(normalizeNameKey(allNames[targetIndex]));
  }

  // Enforce >= 5 transcripts strictly between in BOTH directions
  const windowStart = Math.max(0, targetIndex - MIN_GAP_BETWEEN_REPEATS);
  const windowEnd = Math.min(allNames.length - 1, targetIndex + MIN_GAP_BETWEEN_REPEATS);
  for (let i = windowStart; i <= windowEnd; i++) {
    if (i === targetIndex) continue;
    const key = normalizeNameKey(allNames[i] || '');
    if (key) forbiddenKeys.add(key);
  }

  // If replacing a call in positions #1..#14, forbid all other names in #1..#14
  if (targetIndex < NO_REPEAT_BEFORE_INDEX) {
    const uniqueLimit = Math.min(allNames.length, NO_REPEAT_BEFORE_INDEX);
    for (let i = 0; i < uniqueLimit; i++) {
      if (i === targetIndex) continue;
      const key = normalizeNameKey(allNames[i] || '');
      if (key) forbiddenKeys.add(key);
    }
  }

  const allUsedKeys = new Set(
    allNames
      .filter((_, idx) => idx !== targetIndex)
      .map(normalizeNameKey)
      .filter(Boolean)
  );

  const valid = pool.filter((name) => !forbiddenKeys.has(normalizeNameKey(name)));
  const validUnused = valid.filter((name) => !allUsedKeys.has(normalizeNameKey(name)));

  if (validUnused.length > 0) {
    return pickRandom(validUnused, rng);
  }
  if (valid.length > 0) {
    return pickRandom(valid, rng);
  }
  return pickRandom(pool, rng);
}
