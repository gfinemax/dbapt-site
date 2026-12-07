export const correspondenceTypes = ["수신", "발신", "회신", "기타", "공고"] as const;

export type CorrespondenceType = (typeof correspondenceTypes)[number];

export const validCorrespondenceTypes: ReadonlySet<string> = new Set(correspondenceTypes);
