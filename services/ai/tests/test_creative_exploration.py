import pytest

from app.prompts.creative import creative_brief, selected_subject


def test_recent_treatments_change_recommendations_without_exposing_copy() -> None:
    for topic in ("أثر النساء في المجتمع", "Women in our community"):
        first = creative_brief(topic)
        assert first == creative_brief(topic)
        recommendations = first["directionsToExplore"]
        assert isinstance(recommendations, list) and recommendations[0]["angle"] == "human"
        adjusted = creative_brief(topic, [{"direction": "Private portrait of founder"}] * 3)
        assert adjusted["recentTreatments"] == ["human"]
        assert "Private" not in str(adjusted)
        assert "human" not in str(adjusted["directionsToExplore"])


@pytest.mark.parametrize(
    ("topic", "cue"),
    [
        ("Show the snap of a cookie for the home bakery", "temperature"),
        ("ورشة لصناعة الفخار في البحرين", "maker"),
        ("Post a first lesson for the coaching programme", "beginner"),
        ("صوّر خطوة من جلسة العناية بالبشرة", "technique"),
        ("بصمة رائدات البحرين في المجتمع", "another person"),
    ],
)
def test_business_evidence_and_visual_variety(topic: str, cue: str) -> None:
    history = ["لقطة من الأعلى"] * 2 + ["Macro close-up with a private product name"]
    result = creative_brief(topic, history)
    assert cue in str(result["storyQuestion"])
    angles = result["directionsToExplore"]
    assert isinstance(angles, list)
    frames = {row["framing"] for row in angles}
    assert len(frames) == 3 and not frames.intersection({"overhead", "detail"})
    assert "private" not in str(result)


def test_specific_campaign_slot_informs_short_requests_and_never_uses_unselected_work() -> None:
    context: dict[str, object] = {
        "campaignPlans": [
            {"id": "elsewhere", "summary": "Salon", "ideas": []},
            {
                "id": "here",
                "summary": "Local makers",
                "ideas": [
                    {"week": 1, "actionIndex": 0, "title": "Private bakery"},
                    {
                        "week": 2,
                        "actionIndex": 0,
                        "title": "بصمة المرأة",
                        "description": "Show the effect",
                    },
                ],
            },
        ]
    }
    assert selected_subject(context) == ""
    context["selectedWork"] = {"campaignId": "here", "week": 2, "actionIndex": 0}
    subject = selected_subject(context)
    assert "بصمة" in subject and "Private" not in subject and "Salon" not in subject
    assert "another person" in str(creative_brief("Prepare it", subject=subject))
    context["selectedWork"] = {"contentItemId": "draft"}
    context["drafts"] = [{"id": "draft", "brief": "Coffee beans"}]
    assert "temperature" in str(creative_brief("Prepare it", subject=selected_subject(context)))
    assert "technique" in str(
        creative_brief("Create a salon post", subject=selected_subject(context))
    )
    assert creative_brief("Make a makeup post", ["Makeup"])["recentTreatments"] == []
