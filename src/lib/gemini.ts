import { GoogleGenAI } from "@google/genai";

export interface MetadataResult {
  title: string;
  keywords: string[];
}

export class GeminiService {
  private keys: string[] = [];
  private currentKeyIndex: number = 0;

  constructor(initialKeys: string[] = []) {
    this.keys = initialKeys.length > 0 ? initialKeys : [process.env.GEMINI_API_KEY || ""];
  }

  setKeys(newKeys: string[]) {
    this.keys = newKeys;
    this.currentKeyIndex = 0;
  }

  private getNextKey(): string | null {
    if (this.currentKeyIndex >= this.keys.length) return null;
    return this.keys[this.currentKeyIndex++];
  }

  async generateMetadata(
    imageBase64: string,
    mimeType: string,
    titleWordCount: number,
    keywordCount: number
  ): Promise<MetadataResult> {
    this.currentKeyIndex = 0;
    let lastError: any = null;

    while (this.currentKeyIndex < this.keys.length) {
      const apiKey = this.getNextKey();
      if (!apiKey) break;

      try {
        const ai = new GoogleGenAI({ apiKey });
        
        const prompt = `Analyze this image for Adobe Stock metadata.
        STRICT CONSTRAINTS:
        1. Title: Generate a descriptive title. It MUST be between 5 and ${titleWordCount} words.
        2. Keywords: Generate a list of exactly ${keywordCount} relevant keywords. They must be highly relevant for stock photography.
        
        Return the result in JSON format:
        {
          "title": "a descriptive title here",
          "keywords": ["keyword1", "keyword2", ...]
        }`;

        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              { inlineData: { data: imageBase64, mimeType } },
              { text: prompt }
            ]
          },
          config: {
            responseMimeType: "application/json"
          }
        });

        const result = JSON.parse(response.text || "{}");
        return {
          title: result.title || "Untitled",
          keywords: result.keywords || []
        };
      } catch (error) {
        console.error(`API Key failed:`, error);
        lastError = error;
      }
    }
    throw lastError || new Error("Add your own Gemini API key first — paste it in the API Key box.");
  }

  async generateAIPrompt(
    imageBase64: string,
    mimeType: string
  ): Promise<string> {
    this.currentKeyIndex = 0;
    let lastError: any = null;

    while (this.currentKeyIndex < this.keys.length) {
      const apiKey = this.getNextKey();
      if (!apiKey) break;

      try {
        const ai = new GoogleGenAI({ apiKey });
        
        const prompt = `Analyze this image and generate a detailed, high-quality AI image generation prompt (for Midjourney, DALL-E, etc.) that would recreate this exact image style, lighting, composition, and subject matter.
        
        Return the result in JSON format:
        {
          "prompt": "the detailed prompt here"
        }`;

        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              { inlineData: { data: imageBase64, mimeType } },
              { text: prompt }
            ]
          },
          config: {
            responseMimeType: "application/json"
          }
        });

        const result = JSON.parse(response.text || "{}");
        return result.prompt || "";
      } catch (error) {
        console.error(`API Key failed:`, error);
        lastError = error;
      }
    }
    throw lastError || new Error("Add your own Gemini API key first — paste it in the API Key box.");
  }
}

export const geminiService = new GeminiService();
