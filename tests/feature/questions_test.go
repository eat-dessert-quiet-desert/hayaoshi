package feature_test

import (
	"net/url"
	"strings"
	"testing"

	"go.laravel.com/broadcasttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/models"
	"app/tests"
)

func TestTheHostMovesTheRoomToTheNextQuestion(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	host := client.NewBrowser()
	loser := client.NewBrowser()
	join(client, room, "たろう")
	join(loser, room, "じろう")

	host.Get(models.HostPath(token)).AssertOK().AssertInertia("Host/Lobby").
		AssertProp("nextUrl", models.NextQuestionPath(token))

	press(client, room, 1)

	next(host, token, 1).AssertRedirect(models.HostPath(token)).AssertInertia("Host/Lobby").
		AssertProp("questionNo", 2).
		AssertProp("winner", nil)
	assertWinner(t, client, room, 2, "")

	assertScreen(t, client.Get(room.PlayPath()), 2, "", false)
	assertScreen(t, loser.Get(room.PlayPath()), 2, "", false)
	assertScreen(t, press(loser, room, 2), 2, "じろう", true)
}

func TestTheHostCanSkipAQuestionNobodyWon(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	next(client, token, 1).AssertRedirect(models.HostPath(token)).AssertProp("questionNo", 2)
	next(client, token, 2).AssertProp("questionNo", 3)
	assertWinner(t, client, room, 3, "")
}

func TestOnlyTheHostLinkMovesTheRoomToTheNextQuestion(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	other, otherToken := createRoom(t, client.Context())

	participant := client.NewBrowser()
	join(participant, room, "たろう")
	press(participant, room, 1)

	// The device has opened the host link, so its session may listen to the room. That mark moves nothing.
	host := client.NewBrowser()
	host.Get(models.HostPath(token)).AssertOK()

	notTheHostLink := []string{
		room.JoinCode,
		unusedJoinCode(room),
		strings.Repeat("a", len(token)),
		token[:len(token)-1],
		token + "a",
		strings.ToUpper(token),
		room.HostTokenHash,
	}
	for _, sender := range []*laraveltest.Client{participant, host, client.NewBrowser()} {
		for _, guess := range notTheHostLink {
			if guess == token {
				continue
			}
			next(sender, guess, 1).AssertNotFound()
		}
		sender.Post(room.PlayPath()+"/questions", questionNo(1)).AssertNotFound()
		sender.Post(room.JoinPath()+"/questions", questionNo(1)).AssertNotFound()
	}
	assertWinner(t, client, room, 1, "たろう")
	assertWinner(t, client, other, 1, "")

	// Another room's host link moves that room, and only that room.
	next(host, otherToken, 1).AssertRedirect(models.HostPath(otherToken))
	assertWinner(t, client, room, 1, "たろう")
	assertWinner(t, client, other, 2, "")

	// The link itself is enough: a device that never opened the host screen can use it.
	next(client.NewBrowser(), token, 1).AssertRedirect(models.HostPath(token))
	assertWinner(t, client, room, 2, "")
}

func TestSendingTheSameQuestionTwiceMovesTheRoomOnlyOnce(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, token := createRoom(t, client.Context())
	secondTab := client.NewBrowser()
	join(client, room, "たろう")

	next(client, token, 1).AssertProp("questionNo", 2)
	next(client, token, 1).AssertRedirect(models.HostPath(token)).AssertProp("questionNo", 2)
	next(secondTab, token, 1).AssertRedirect(models.HostPath(token)).AssertProp("questionNo", 2)
	assertWinner(t, client, room, 2, "")
	assertQuestionBroadcasts(t, broadcasts, room, sent{2, ""})

	// A stale send must not wipe the winner of the question the room is on now.
	press(client, room, 2)
	next(secondTab, token, 1).AssertProp("questionNo", 2).AssertProp("winner", "たろう")
	assertWinner(t, client, room, 2, "たろう")

	// Nor can anyone jump ahead of the room.
	next(client, token, 3).AssertProp("questionNo", 2).AssertProp("winner", "たろう")
	assertWinner(t, client, room, 2, "たろう")
	assertQuestionBroadcasts(t, broadcasts, room, sent{2, ""}, sent{2, "たろう"})
}

func TestHostTabsSendingAtTheSameMomentMoveTheRoomOnlyOnce(t *testing.T) {
	client := tests.NewWithoutSharedTransaction(t)
	room, token := createRoom(t, client.Context())
	tabs := make([]*laraveltest.Client, simultaneousDevices)
	for i := range tabs {
		tabs[i] = client.NewBrowser()
	}

	for from := int64(1); from <= simultaneousRounds; from++ {
		responses := make([]*webtest.Response, len(tabs))
		atOnce(len(tabs), func(i int) {
			responses[i] = next(tabs[i], token, from)
		})

		for _, response := range responses {
			response.AssertOK().AssertProp("questionNo", from+1)
		}
		assertWinner(t, client, room, from+1, "")
	}
}

func TestMovingToTheNextQuestionWithoutAValidQuestionNumberIsRejected(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	join(client, room, "たろう")
	press(client, room, 1)

	for _, sent := range []url.Values{{}, {"question_no": {""}}, {"question_no": {"0"}}, {"question_no": {"-1"}}, {"question_no": {"abc"}}} {
		client.From(models.HostPath(token)).Post(models.NextQuestionPath(token), sent).
			AssertRedirectBackWithErrors("question_no")
	}
	assertWinner(t, client, room, 1, "たろう")
}

func TestAPressForTheQuestionTheHostLeftIsNotAccepted(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, token := createRoom(t, client.Context())
	host := client.NewBrowser()
	late := client.NewBrowser()
	join(client, room, "たろう")
	join(late, room, "じろう")

	press(client, room, 1)
	next(host, token, 1)

	assertScreen(t, press(late, room, 1).AssertRedirect(room.PlayPath()), 2, "", false)
	assertScreen(t, press(client, room, 1), 2, "", false)
	assertWinner(t, client, room, 2, "")
	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"}, sent{2, ""})

	assertScreen(t, press(late, room, 2), 2, "じろう", true)
	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"}, sent{2, ""}, sent{2, "じろう"})
}

func TestTheHostsNextQuestionIsBroadcastToTheRoomOnly(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, token := createRoom(t, client.Context())
	other, _ := createRoom(t, client.Context())

	next(client, token, 1)

	assertQuestionBroadcasts(t, broadcasts, room, sent{2, ""})
	assertQuestionBroadcasts(t, broadcasts, other)
}

func TestTheHostStillMovesOnWhenTheBroadcastFails(t *testing.T) {
	client := tests.New(t, unreachableReverb())
	room, token := createRoom(t, client.Context())

	next(client, token, 1).AssertRedirect(models.HostPath(token)).AssertProp("questionNo", 2)
	assertWinner(t, client, room, 2, "")
}

// next sends what the host's screen sends: the question that screen was showing.
func next(client *laraveltest.Client, token string, from int64) *webtest.Response {
	return client.From(models.HostPath(token)).Post(models.NextQuestionPath(token), questionNo(from))
}
