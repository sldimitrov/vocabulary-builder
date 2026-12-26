// Our own fixes on top of the public word data. Words are written as "lemma:pos", as in their ids.
// build.mts stops with an error when a fix no longer matches the data, so nothing here goes stale silently.

/** Words where the wrong meaning came first. The text is the start of the explanation to put first. */
export const mainMeaning: Record<string, string> = {
  'online:a': 'connected to a computer network',
  'streaming:a': '(computer science) using or relating to',
}

/** Worth teaching, although the rules in build.mts leave them out: too common, or wrongly suspected. */
export const teach = ['go:v', 'know:v', 'like:v', 'get:v', 'come:v', 'parking:n', 'classic:a', 'upper:a', 'unpleasant:a']

/**
 * Never taught, in any part of speech: common in subtitles for another reason (names, "haven't",
 * Korean and Japanese series), or listed with a dated meaning first.
 */
export const neverTeach =
  (
    'gay queer haven despite harry jimmy billy bobby molly sally carol donna victor teddy sandy batman chuck ' +
    'sierra hartley lohan mirza moulin yer ard rem crit wai hardsub oppa noona nuna eonni unnie sunbae senpai'
  ).split(' ')

/** Everyday words the public data doesn't have yet. The explanations are ours. */
export const add: { lemma: string; pos: 'n' | 'v' | 'a' | 'r'; gloss: string; examples: string[] }[] = [
  { lemma: 'app', pos: 'n', gloss: 'a computer program made for one purpose, especially on a phone', examples: ['she checks the weather in an app'] },
  { lemma: 'selfie', pos: 'n', gloss: 'a photo that you take of yourself, usually with a phone', examples: ['they took a selfie on the beach'] },
  { lemma: 'offline', pos: 'a', gloss: 'not connected to the internet', examples: ['you can read the book offline'] },
  { lemma: 'username', pos: 'n', gloss: 'the name you use to sign in to a website or app', examples: ['choose a username and a password'] },
  { lemma: 'login', pos: 'n', gloss: 'the details you type to get into a computer, website or app', examples: ['I forgot my login'] },
  { lemma: 'inbox', pos: 'n', gloss: 'the place where new emails or messages arrive', examples: ['your message is still in my inbox'] },
  { lemma: 'hoodie', pos: 'n', gloss: 'a warm top made of soft cotton, with a hood', examples: ['he wore a grey hoodie'] },
  { lemma: 'barista', pos: 'n', gloss: 'a person who makes and serves coffee in a café', examples: ['the barista knows my order'] },
  { lemma: 'wifi', pos: 'n', gloss: 'a way of connecting to the internet without a cable', examples: ['the hotel has free wifi'] },
]
