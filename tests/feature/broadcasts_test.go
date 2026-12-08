package feature_test

import (
	"fmt"
	"net/url"
	"testing"

	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/events"
	"app/models"
	"app/services"
	"app/tests"
)

const testSocket = "1234.5678"

func TestTheWinningPressIsBroadcastToTheRoomExactlyOnce(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, _ := createRoom(t, client.Context())
	loser := client.NewBrowser()
	join(client, room, "たろう")
	join(loser, room, "じろう")

	press(client, room, 1)

	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"})

	press(loser, room, 1)
	press(client, room, 1)
	press(loser, room, 2)

	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"})
}

func TestMovingToTheNextQuestionIsBroadcastToTheRoom(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, _ := createRoom(t, client.Context())
	late := client.NewBrowser()
	join(client, room, "たろう")
	join(late, room, "じろう")

	press(client, room, 1)
	advance(t, client, room, 1)

	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"}, sent{2, ""})

	if _, err := services.From(client.Context()).Buzz.Advance(client.Context(), room, 1); err != nil {
		t.Fatalf("advance: %v", err)
	}
	press(late, room, 1)

	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"}, sent{2, ""})

	press(late, room, 2)

	assertQuestionBroadcasts(t, broadcasts, room, sent{1, "たろう"}, sent{2, ""}, sent{2, "じろう"})
}

func TestARoomIsNotToldAboutAnotherRoom(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	a, _ := createRoom(t, client.Context())
	b, _ := createRoom(t, client.Context())
	join(client, a, "たろう")
	join(client, b, "じろう")

	press(client, a, 1)

	assertQuestionBroadcasts(t, broadcasts, a, sent{1, "たろう"})
	assertQuestionBroadcasts(t, broadcasts, b)
}

func TestAPressStillWinsWhenTheBroadcastFails(t *testing.T) {
	client := tests.New(t, unreachableReverb())
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	assertScreen(t, press(client, room, 1).AssertRedirect(room.PlayPath()), 1, "たろう", true)
	assertWinner(t, client, room, 1, "たろう")
}

func TestJoiningIsBroadcastToTheRoom(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	room, _ := createRoom(t, client.Context())
	other, _ := createRoom(t, client.Context())

	join(client, room, "たろう")
	join(client.NewBrowser(), room, "たろう")
	join(client.NewBrowser(), other, "よその人")

	joined := broadcasts.Broadcasted[events.ParticipantJoined]()
	if len(joined) != 2 {
		t.Fatalf("%d joins were broadcast, want 2 (the nickname already taken is not a join)", len(joined))
	}
	for i, want := range []models.Room{room, other} {
		if got := joined[i].Channels; len(got) != 1 || got[0] != roomChannel(want) {
			t.Fatalf("join %d was broadcast on %v, want only %v", i, got, roomChannel(want))
		}
	}
	if !joined[0].Queued {
		t.Fatal("a join was published inside the request, want it queued")
	}
}

func TestTheScreensListenOnTheRoomsChannel(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	join(client, room, "たろう")

	listeners := map[string]string{"questionNo": "QuestionChanged", "winner": "QuestionChanged"}
	assertLiveProps(t, client.Get(room.PlayPath()), room, listeners)

	listeners["nicknames"] = "ParticipantJoined"
	assertLiveProps(t, client.NewBrowser().Get("/host/"+token), room, listeners)
}

func TestOnlyTheRoomsParticipantsAndHostMayListenToItsChannel(t *testing.T) {
	client := tests.New(t, reverb())
	room, token := createRoom(t, client.Context())
	other, otherToken := createRoom(t, client.Context())

	participant := client.NewBrowser()
	join(participant, room, "たろう")
	subscribe(participant, room).AssertOK().AssertJSONMatches(func(grant *webtest.JSON) { grant.Has("auth").Etc() })

	host := client.NewBrowser()
	host.Get("/host/" + token).AssertOK()
	subscribe(host, room).AssertOK()

	subscribe(client.NewBrowser(), room).AssertForbidden()

	visitor := client.NewBrowser()
	visitor.Get(room.JoinPath()).AssertOK()
	subscribe(visitor, room).AssertForbidden()

	outsider := client.NewBrowser()
	join(outsider, other, "よその人")
	subscribe(outsider, room).AssertForbidden()

	otherHost := client.NewBrowser()
	otherHost.Get("/host/" + otherToken).AssertOK()
	subscribe(otherHost, room).AssertForbidden()

	for _, name := range []string{"private-rooms.999999", "private-rooms.abc", "private-rooms", "rooms." + fmt.Sprint(room.ID)} {
		participant.Post("/broadcasting/auth", url.Values{"socket_id": {testSocket}, "channel_name": {name}}).
			AssertForbidden()
	}
}

type sent struct {
	questionNo int64
	winner     string
}

// assertQuestionBroadcasts checks every QuestionChanged sent to the room so far, oldest first: the channel,
// what a plain listener reads, what the screens' props become, and that none of them waited in the queue.
func assertQuestionBroadcasts(t *testing.T, broadcasts *broadcasttest.Fake, room models.Room, want ...sent) {
	t.Helper()

	var got []broadcasttest.Broadcast
	for _, b := range broadcasts.Broadcasted[events.QuestionChanged]() {
		if b.Event.(events.QuestionChanged).RoomID == room.ID {
			got = append(got, b)
		}
	}
	if len(got) != len(want) {
		t.Fatalf("%d question changes were broadcast to room %d, want %d", len(got), room.ID, len(want))
	}

	for i, b := range got {
		var winner any
		if want[i].winner != "" {
			winner = want[i].winner
		}

		if len(b.Channels) != 1 || b.Channels[0] != roomChannel(room) {
			t.Fatalf("broadcast %d went to %v, want only %v", i, b.Channels, roomChannel(room))
		}
		if b.Queued {
			t.Fatalf("broadcast %d waited in the queue, want it published at once", i)
		}

		payload := b.Payload()
		if payload["question_no"] != float64(want[i].questionNo) || payload["winner"] != winner {
			t.Fatalf("broadcast %d carried %v, want question %d won by %v", i, payload, want[i].questionNo, winner)
		}
		if _, leaked := payload["RoomID"]; leaked || len(payload) != 3 {
			t.Fatalf("broadcast %d carried %v, want only question_no, winner and the props", i, payload)
		}

		props, _ := payload["__inertia"].(map[string]any)["props"].(map[string]any)
		if len(props) != 2 || props["questionNo"] != float64(want[i].questionNo) || props["winner"] != winner {
			t.Fatalf("broadcast %d set the props %v, want questionNo %d and winner %v", i, props, want[i].questionNo, winner)
		}
	}
}

// assertLiveProps checks that each prop is refreshed by its event, heard on the room's channel only.
func assertLiveProps(t *testing.T, response *webtest.Response, room models.Room, want map[string]string) {
	t.Helper()

	type listener struct {
		Channel struct {
			Name string `json:"name"`
			Type string `json:"type"`
		} `json:"channel"`
		Events []string `json:"events"`
	}
	page := response.AssertOK().Reload().JSON[struct {
		LiveProps map[string]struct {
			Listeners []listener `json:"listeners"`
		} `json:"liveProps"`
	}]()

	if len(page.LiveProps) != len(want) {
		t.Fatalf("live props = %v, want %v", page.LiveProps, want)
	}
	for prop, event := range want {
		listeners := page.LiveProps[prop].Listeners
		if len(listeners) != 1 || len(listeners[0].Events) != 1 || listeners[0].Events[0] != event {
			t.Fatalf("prop %q listens to %v, want only %s", prop, listeners, event)
		}
		if got := listeners[0].Channel; got.Type != "private" || got.Name != fmt.Sprintf("rooms.%d", room.ID) {
			t.Fatalf("prop %q listens on %v, want the private channel of room %d", prop, got, room.ID)
		}
	}
}

func subscribe(client *laraveltest.Client, room models.Room) *webtest.Response {
	return client.Post("/broadcasting/auth", url.Values{
		"socket_id":    {testSocket},
		"channel_name": {fmt.Sprintf("private-rooms.%d", room.ID)},
	})
}

func roomChannel(room models.Room) broadcast.Channel {
	return broadcast.Private(fmt.Sprintf("rooms.%d", room.ID))
}

// reverb turns on the connection that can sign subscriptions. Nothing is published in these tests.
func reverb() laraveltest.Option {
	return laraveltest.Env(map[string]string{
		"BROADCAST_CONNECTION": "reverb",
		"REVERB_APP_ID":        "test-app",
		"REVERB_APP_KEY":       "test-key",
		"REVERB_APP_SECRET":    "test-secret",
		"REVERB_HOST":          "127.0.0.1",
		"REVERB_PORT":          "1",
		"REVERB_SCHEME":        "http",
	})
}

// unreachableReverb is the same connection, used for publishing: nothing listens on port 1.
func unreachableReverb() laraveltest.Option {
	return reverb()
}
