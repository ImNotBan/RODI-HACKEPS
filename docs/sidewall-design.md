# Sidewall extraction design

The wheel-data lead owns the backend work to parse transcribed sidewall markings (`FR-01`) and extract the same fields from one photo (`FR-02`). Coordinate the manual correction path (`FR-09`) with the frontend owner. Field names and HTTP behavior are defined in [the API contract](api.md). Supported variants and missing markings are open under [Q-07](requirements.md).

```mermaid
flowchart LR
    A["Photo upload"] --> B["Validate and prepare authorized sidewall image"]
    B --> C["Gemini locates width first and reads remaining markings"]
    C --> D["Parse readings and flag unclear fields"]
    T["Transcribed sidewall text"] --> D
    D --> E["Validate and look up ratings"]
    E -->|Complete read| F["SidewallResult"]
    E -->|Missing or ambiguous read| G["Show field-specific manual entry guidance"]
    G -->|Worker enters corrections| D
```

## Backend files

| File | Responsibility |
| --- | --- |
| `backend/app/vision/sidewall_parser.py` | Parse size, service description and DOT date from text. Keep this independent of images, Gemini and FastAPI so the team can test `FR-01` directly. |
| `backend/app/vision/sidewall_ratings.py` | Map load and speed indices to the documented `load_kg` and `speed_kmh` fields using reviewed reference tables. Treat unknown indices as unresolved. |
| `backend/app/vision/sidewall_gemini.py` | Prepare the image in memory, call Gemini with an internal structured-output schema, and validate the provider response. |
| `backend/app/vision/sidewall.py` | Run the extraction steps. Use a separate `build_sidewall_result` method to validate parsed input, resolve ratings, and construct `SidewallResult`. Keep incomplete readings and field-level issues internal. |
| `backend/app/main.py` | Pass approved uploads to the analysis function and expose the success and correction responses in the API contract. |

## Processing order

1. **Send the sidewall image to Gemini and find the width first (`FR-02`).** Apply the photo's orientation metadata and crop out unrelated content while keeping the full visible sidewall. Send the authorized crop as inline image bytes with its MIME type. Ask Gemini to locate the width at the start of a size string such as `205/`, then read the nearby profile, construction, rim and ratings in the marking's reading direction. Ask it to search the entire crop for the DOT date. Preserve readable fields even if Gemini cannot locate the width.
2. **Read and structure the data (`FR-01`, `FR-02`).** Request structured JSON with one entry for each physical marking: width, profile, construction, rim, load index, speed rating and four-digit DOT date. Each entry carries literal text and a status of `readable`, `not_found` or `unclear`. Use `null` text for absent or ambiguous readings and instruct Gemini to avoid inferring values from the model or other markings. Validate this provider response locally. Pass readable values to the parser and then to `build_sidewall_result`. The builder splits DOT into week and year, derives `load_kg` and `speed_kmh` from reviewed tables, and validates the result against [`SidewallResult`](../backend/app/contracts.py). Flag invalid readings for correction. Confidence calculation remains pending validation against labelled photos.
3. **Ask the worker for unclear fields (`FR-09`).** Keep reliable readings prefilled in the correction form. For each missing or conflicting field, show the field name and where to find it on the tire. Offer a retake or manual entry. Validate the corrected values and recalculate any dependent ratings using the same parsing, validation and lookup rules.

| Unclear field | Message shown to the worker |
| --- | --- |
| Width or profile | “Read the size on the sidewall. Enter the width before the slash and the profile after it, for example 205 and 55 in 205/55.” |
| Construction or rim diameter | “Look just after the profile. In R16, R is the construction and 16 is the rim diameter.” |
| Load index or speed rating | “Look just after the tire size. In 91V, 91 is the load index and V is the speed rating.” |
| DOT manufacturing date | “Look for DOT on the sidewall. Enter the final four digits of the code. If the date is missing on this side, check the opposite side.” |

### Contract boundary for manual entry

The API requires a complete `SidewallResult` on success. The worker receives separate correction details and can submit a transcript or corrected field values through the [sidewall API](api.md#anàlisi-del-flanc). The backend revalidates the full set of readings on every submission.

Use application-owned prompts for `not_found`, `unclear` and locally rejected fields. Treat timeouts, provider errors and malformed JSON as analysis failures. Let the worker retry or enter the markings manually without attributing the failure to a specific marking.

## Gemini configuration and data exposure

Store `GEMINI_API_KEY` in the ignored `backend/.env` file, set `GEMINI_MODEL=gemini-3.8-flash`, and start Uvicorn with `--env-file .env`; the application does not load this file by itself. The photo route uses mock mode by default. Set `SIDEWALL_GEMINI_ENABLED=1` only on a controlled deployment where every submitted image is cleared for Gemini. Send sidewall-only photos to the endpoint. The adapter supports an optional crop for callers that already know the sidewall bounds. It sends prepared image bytes and an extraction prompt to Google. The current integration accepts images only: `/api/analyze/damages` still returns mock results for images and videos and does not call Gemini. Video analysis would require a separate Files API integration and privacy review. Send only synthetic or team-created non-sensitive samples until RODI or the organizers explicitly authorize private photos. Confirm the applicable data-use and retention terms before enabling private-photo use. [Gemini image input](https://ai.google.dev/gemini-api/docs/image-understanding) · [Structured output](https://ai.google.dev/gemini-api/docs/structured-output) · [API keys](https://ai.google.dev/gemini-api/docs/api-key)

## First supported example

For synthetic text `205/55 R16 91V DOT 3423`, read width `205` mm, profile `55`, construction `R`, rim `16` inches, load index `91`, speed rating `V`, and DOT week `34`, year `2023`. Resolve the two rating equivalents from the lookup tables. Parse the size and service description together. Use the DOT context to distinguish the date from unrelated four-digit numbers, and flag invalid weeks or conflicting reads for review.

## Implementation and verification

1. **Text first.** Test the synthetic example, spacing variations, invalid DOT weeks, unrelated four-digit numbers, missing markings and conflicting candidates. Verify both rating equivalents against the reviewed tables.
2. **Photo next.** Check width-first extraction on rotated photos, DOT away from the size marking, and explicit field statuses for blurred or absent markings. Measure field-level and complete-read accuracy with labelled synthetic or authorized photos. The backend owner coordinates capture and ground truth. Test provider failures with simulated responses.
3. **Integrate after review.** Verify that a blurred field triggers the matching prompt, reliable values remain prefilled, and a correction passes validation and refreshes the derived ratings. Check endpoint compatibility and the agreed unreadable-photo behavior with the frontend owner.

Merge gate: parser and endpoint tests, labelled photo evaluation, and a manual-correction check with the frontend owner. Confidence calibration and authorization to send private photos remain open. The MVP implements metric passenger-tire sizes with whole-inch rims, modern four-digit DOT dates, and UN R30 load indices 50–120 and speed symbols. [UN R30, Annex 4 and section 2.29.1](https://unece.org/fileadmin/DAM/trans/main/wp29/wp29regs/r030r3e.pdf)
