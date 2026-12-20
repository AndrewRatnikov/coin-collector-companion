# Learning log: ai/catalog-assistant

## Setup

- Model: gemini-3.5-flash-lite, free tier
- Free-tier limits: ___requests/min,___ tokens/min, ___ requests/day (from AI Studio)

## Week 1: first call and streaming

- Built: a "Describe this coin" button on the coin page that streams a Gemini description from `POST /ai/coins/:id/description`, with loading, error and Stop states behind a flag.
- Surprised me: the first call after a restart took about 5 s to its first chunk; the next ones took about 0.8 s.
- Number: about $0.0002 and about 1 second per description.

## Week 1 - Day 3

first chunk: 5131 ms, total: 5412 ms
first chunk: 780 ms, total: 1062 ms
first chunk: 795 ms, total: 1043 ms

## Week 1 - Day 4

--- temperature 0, run 1 ---
The 1909-S VDB Lincoln Wheat cent is one of the most famous and sought-after small cents in United States numismatics. Minted in San Francisco, it features Victor David Brenner's initials on the reverse,
which were quickly removed due to public controversy. Only 484,000 of these bronze coins were produced, making them rare and highly valuable in all grades.

--- temperature 0, run 2 ---
The 1909-S VDB Lincoln Wheat cent is one of the most famous and sought-after United States coins, minted in San Francisco with designer Victor David Brenner's initials on the reverse. It has a low mintage
 of just 484,000 pieces, making it a key date in the Lincoln cent series. I am not certain of the exact current market value for every grade, but specimens in pristine condition command tens of thousands
of dollars.

--- temperature 1, run 1 ---
The 1909-S VDB Lincoln Wheat cent is one of the most famous and desirable United States coins, struck at the San Francisco Mint with designer Victor David Brenner's initials on the reverse. It features a
profile of Abraham Lincoln on the obverse and two wheat stalks on the reverse, with a very low mintage of just 484,000 pieces. Due to its high collector demand, it is frequently counterfeited, so authenti
cation of the "S" mintmark and "V.D.B." initials is strongly recommended.

--- temperature 1, run 2 ---
The 1909-S VDB Lincoln Wheat cent is one of the most famous and valuable small cent varieties in United States numismatics. It features Victor David Brenner's initials on the reverse bottom rim and was mi
nted in San Francisco with a very low mintage of 484,000. I am not certain of the exact current market value without consulting the latest price guides, but high-grade specimens routinely command thousand
s of dollars.
