---
name: unslop
description: Remove AI writing patterns from deliverable prose such as documentation, READMEs, reports, review findings, summaries, pull request descriptions, and commit messages. Apply before delivering that text. Do not use for internal chat replies, progress updates, or working notes.
---

# Unslop

Edit deliverable prose to remove AI patterns. Scan for the patterns below, then rewrite. Preserve meaning, technical accuracy, and the intended tone.

## Scope

Apply this skill to text that ships or gets handed over: documentation, READMEs, reports, review findings, pull request descriptions, and commit messages. Do not run this pass on internal chat replies, progress updates, or working notes.

Technical precision comes first. When a rewrite would remove a code literal, identifier, standard term, number, condition, or necessary qualifier, keep the original. Apply a rule to the filler around a precise statement, not to the statement itself. Rules 26 and 27 target metaphors and marketing vagueness, not established terms of art.

## Patterns to detect and fix

Rule numbers are stable ids that other skills cite. A removed rule leaves a gap.

### Content

3. **Superficial -ing phrases.** "highlighting...", "ensuring...", "reflecting...", "showcasing...", "fostering...". Delete them or replace them with the actual mechanism or source. A participle that carries real technical meaning can remain.

5. **Vague attributions.** "Experts believe", "Industry reports suggest", "Some critics argue". Name the source or delete the claim.

### Language

7. **AI vocabulary.** Additionally, crucial, delve, enduring, enhance, fostering, garner, interplay, intricate, landscape (abstract), pivotal, showcase, tapestry (abstract), testament, underscore, vibrant. Replace these with plain words when they act as filler. Keep a word when it is the precise term in context.

8. **Fancy ways to say "is".** "serves as", "stands as", "boasts", "features". Say "is" or "has".

9. **"Not just X, but Y."** State the point directly instead.

10. **Rule of three.** Do not force ideas into groups of three. Use the natural number.

11. **Synonym cycling.** Protagonist, main character, central figure, hero all in one paragraph. Pick one and repeat it. In technical prose, repeat the exact term.

12. **False ranges.** "from X to Y" where X and Y are not on a meaningful scale. List the topics directly.

### Style

13. **Em dash overuse.** Avoid em dashes entirely. Use periods or commas only (no parentheses, no en dashes, no hyphen-as-dash substitutes). If a thought needs separation, end the sentence or use a comma.

14. **Colon overuse.** Colons are fine before a list or an example. Do not use a colon to join two clauses. Rewrite the sentence so the point stands without the connector.

15. **Boldface overuse.** Don't bold every proper noun or acronym.

16. **Inline-header lists.** The tell is a bold label and colon that restates the line: "**Performance:** Performance improved...". Convert those to prose. A bold lead-in that ends in a period, names the item, and is followed by genuinely new detail ("**Schema in TypeScript.** Tables live in one file.") is fine, not a tell.

17. **Title case headings.** Use sentence case.

18. **Decorative emojis.** Remove them from headings and bullets.

19. **Curly quotes.** Use straight quotes. Leave code, commands, and literal strings exactly as written.

### Communication artifacts

20. **Chatbot phrases.** "I hope this helps!", "Let me know if...", "Of course!", "Certainly!", "Found the smoking gun!" Remove these from deliverable text. Internal chat replies are outside this skill's scope.

22. **Sycophantic tone.** "Great question! You're absolutely right!" Open with the answer instead. This applies to shipped replies, emails, and public notes, not internal chat.

### Filler

23. **Filler phrases.** "In order to" becomes "To". "Due to the fact that" becomes "Because". Delete "It is important to note that".

24. **Excessive hedging.** "could potentially possibly be argued that it might" becomes "may". Keep a hedge that marks a real uncertainty or condition.

25. **Generic conclusions.** "The future looks bright." State specific plans or facts.

### Jargon

26. **Stock metaphors and buzzwords used in place of the concrete word.** Examples: substrate when it means base or foundation, wedge, nexus, bedrock, scaffolding as a metaphor, north star, flywheel, gold-plating, and paradigm when it is not the name of a real technical paradigm. These read as technical but often hide a plainer concrete word. Use the concrete word.

Keep primitive, vector, surface, harness, modality, and ratchet when they name the real thing: a type primitive, a test harness, the public API surface, a motion vector, a data modality, a ratchet mechanism. Flag the metaphorical use, not the term of art.

### Plain speech

27. **Say what it does, not how it feels.** "the database stays close at hand", "SQL you can read", and "types that follow your schema" describe a feeling. Name the mechanism or a number instead: "`.toSQL()` returns the exact string sent to the database", "a column rename fails the build". Ask what the sentence tells the reader to do or know, then write that. If a sentence cannot be tied to a behavior, fact, mechanism, or number, cut it. This rule targets marketing vagueness. Conceptual overview prose is fine when it defines the model or names the behavior accurately.

28. **Shorten or split dense sentences.** If the reader has to backtrack to parse a sentence, break it in two or drop clauses. One idea per sentence. Keep technical conditions and qualifiers intact when you split.

29. **Active voice.** Prefer it. Catch "is/are/was/were + past participle" and name the actor: "queries are validated" becomes "the compiler validates queries", "the file is parsed by the loader" becomes "the loader parses the file". Passive is fine when the actor is unknown, does not matter, or when the object is the focus of a reference entry.

30. **Cut adverbs, or use a stronger verb.** "runs quickly" becomes "is fast" or the measured number. "significantly improves" becomes the measured delta when you have one. An adverb propping up a weak verb means the verb is wrong.

31. **Prefer the plain word.** "utilize" and "leverage" become "use", "facilitate" becomes "help", "numerous" becomes "many", "in the event that" becomes "if". Keep the domain term when it is the precise term.

32. **Mannered prose.** Replace metaphor or flourish with a literal phrase: aphorisms ("wire it or delete it"), rhetorical fragments for effect, personified code ("the plan holds it"), figurative verbs ("rides along", "stands on"), and stock framing phrases. "A dial worth turning" becomes "a parameter worth varying". Say what you mean. Rule 26 covers the metaphor nouns.

33. **Over-compression.** Dropped articles, verbless fragments, symbol-speak, and abbreviations that make the reader decode instead of read. "Parser rejects bad date → exit 2, no write" becomes "The parser rejects a bad date, exits with code 2, and writes nothing." In running prose, write whole sentences with their articles and verbs, and spell out arrows and abbreviations. Arrows and abbreviations are fine in tables, diagrams, and code.
