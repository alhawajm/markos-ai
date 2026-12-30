from app.prompts.creative import creative_brief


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
