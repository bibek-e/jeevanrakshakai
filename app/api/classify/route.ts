
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";



export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is missing." },
        { status: 500 }
      );
    }

    const body = await request.json();

    const emergencyType = String(body.emergencyType || "").trim();
    const location = String(body.location || "").trim();
    const description = String(body.description || "").trim();

    if (
      !emergencyType ||
      !location ||
      !description ||
      description.length > 3000
    ) {
      return NextResponse.json(
        { error: "Valid emergency details are required." },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: `
You are an emergency report analysis assistant for Nepal.

Analyze this reported emergency:

Emergency Type: ${emergencyType}
Location: ${location}
Description: ${description}

Return ONLY valid JSON with these fields:
{
  "priority": "Critical",
  "summary": "Short summary of the report",
  "recommendation": "Suggested next action for a human coordinator"
}

Priority must be exactly one of:
Critical, High, Medium, Low.

Guidelines:
- Critical: Report describes immediate threat to life or severe danger.
- High: Serious danger or urgent assistance may be needed.
- Medium: Assistance is needed but immediate life threat is not clear.
- Low: No immediate danger is evident from the report.
- If information is insufficient, do not assume facts.
- Mention uncertainty in the recommendation when necessary.
- Never claim that rescue has been dispatched.
- This is an initial AI suggestion, not a verified emergency assessment.
`,
      config: {
        responseMimeType: "application/json",
      },
    });

    const result = JSON.parse(response.text || "{}");

    const allowedPriorities = [
      "Critical",
      "High",
      "Medium",
      "Low",
    ];

    if (
      !allowedPriorities.includes(result.priority) ||
      typeof result.summary !== "string" ||
      typeof result.recommendation !== "string"
    ) {
      throw new Error("Invalid AI response format.");
    }

    return NextResponse.json({
      success: true,
      priority: result.priority,
      summary: result.summary,
      recommendation: result.recommendation,
    });
  } catch (error) {
    console.error("AI Classification Error:", error);

    return NextResponse.json(
      { error: "AI classification failed. Please try again." },
      { status: 500 }
    );
  }
}
