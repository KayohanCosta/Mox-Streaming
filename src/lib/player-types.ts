export const CONTENT_UNAVAILABLE_MESSAGE = "Este título não está disponível no momento.";

export type MovieLanguage = "pt" | "en";

export interface MovieLanguageOption {
  id: MovieLanguage;
  available: boolean;
  label: string;
  version: "dublado" | "legendado";
  audio_language: string;
}
