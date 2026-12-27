import { Resend } from "resend";
import { NextResponse } from "next/server";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "RESEND_API_KEY is missing" },
        { status: 500 }
      );
    }

    const body = await request.json();

    const {
      reportId,
      fullName,
      phone,
      emergencyType,
      location,
      description,
      latitude,
      longitude,
    } = body;

    if (
      !fullName ||
      !phone ||
      !emergencyType ||
      !location ||
      !description
    ) {
      return NextResponse.json(
        { error: "Required emergency details are missing" },
        { status: 400 }
      );
    }

    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from: "JeevanRakshak AI <onboarding@resend.dev>",
      to: ["bibek.e01@gmail.com"],
      subject: `🚨 New ${escapeHtml(String(emergencyType))} Emergency Report`,
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;color:#222">
          <h2 style="color:#dc2626">JeevanRakshak AI 🇳🇵</h2>
          <h3>New Emergency Report Received</h3>

          <p><strong>Report ID:</strong> ${escapeHtml(String(reportId ?? "Pending"))}</p>
          <p><strong>Name:</strong> ${escapeHtml(String(fullName))}</p>
          <p><strong>Phone:</strong> ${escapeHtml(String(phone))}</p>
          <p><strong>Emergency:</strong> ${escapeHtml(String(emergencyType))}</p>
          <p><strong>Location:</strong> ${escapeHtml(String(location))}</p>
          <p><strong>Description:</strong> ${escapeHtml(String(description))}</p>
          <p><strong>Latitude:</strong> ${escapeHtml(String(latitude ?? "Not available"))}</p>
          <p><strong>Longitude:</strong> ${escapeHtml(String(longitude ?? "Not available"))}</p>

          <hr />
          <p style="color:#dc2626">
            Please review this report in the Admin Dashboard.
          </p>
          <p><strong>JeevanRakshak AI Team</strong></p>
        </div>
      `,
    });

    if (error) {
      console.error("Resend error:", error);

      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Emergency email alert sent successfully!",
      id: data?.id,
    });
  } catch (error) {
    console.error("Email notification error:", error);

    return NextResponse.json(
      { error: "Failed to send emergency email" },
      { status: 500 }
    );
  }
}