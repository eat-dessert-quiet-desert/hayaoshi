package feature_test

import (
	"fmt"
	"net/url"
	"strconv"
	"testing"
	"time"

	"go.laravel.com/broadcasttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/events"
	"app/models"
	"app/tests"
)

func TestRoomCreationAndEntryHaveIndependentLimits(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	for range 6 {
		client.NewBrowser().WithoutRedirects().Post("/rooms", nil).AssertFound()
	}
	blocked := client.NewBrowser().WithoutRedirects().Post("/rooms", nil).AssertTooManyRequests()
	if seconds, err := strconv.Atoi(blocked.Header.Get("Retry-After")); err != nil || seconds < 1 {
		t.Fatalf("Retry-After = %q", blocked.Header.Get("Retry-After"))
	}
	client.AssertDatabaseCount("rooms", 7)

	client.Get("/")
	for range 12 {
		client.From("/").Post("/join", url.Values{"code": {room.JoinCode}}).AssertRedirect(joinPath(room))
	}
	client.From("/").Post("/join", url.Values{"code": {room.JoinCode}}).AssertTooManyRequests()
	other := client.NewBrowser()
	other.Get("/")
	other.From("/").Post("/join", url.Values{"code": {room.JoinCode}}).AssertRedirect(joinPath(room))

	for range 12 {
		client.From(joinPath(room)).Post(joinPath(room), nickname("")).AssertRedirectBackWithErrors("nickname")
	}
	join(client, room, "あお").AssertTooManyRequests()
	join(other, room, "しろ").AssertOK()
	client.AssertDatabaseCount("participants", 1)
}

func TestParticipantsOnOneNetworkCanJoinAndBuzzTogether(t *testing.T) {
	client := tests.NewWithoutSharedTransaction(t)
	room, _ := createRoom(t, client.Context())
	browsers := make([]*laraveltest.Client, simultaneousDevices)
	for i := range browsers {
		browsers[i] = client.NewBrowser()
		browsers[i].Get(joinPath(room)).AssertOK()
	}
	responses := make([]*webtest.Response, len(browsers))
	atOnce(len(browsers), func(i int) {
		responses[i] = join(browsers[i], room, fmt.Sprintf("参加者%d", i))
	})
	for _, res := range responses {
		res.AssertOK().AssertInertia("Participant/Lobby")
	}
	client.AssertDatabaseCount("participants", len(browsers))
	atOnce(len(browsers), func(i int) {
		responses[i] = press(browsers[i], room, 1)
	})
	winner := winnerOf(t, client, room, 1)
	if winner == "" {
		t.Fatal("winner is missing")
	}
	for _, res := range responses {
		res.AssertOK().AssertProp("winner", winner)
	}
}

func TestTabsJoiningWithOneSessionRegisterOneParticipant(t *testing.T) {
	client := tests.NewWithoutSharedTransaction(t)
	room, _ := createRoom(t, client.Context())
	client.Get(joinPath(room)).AssertOK()
	broadcasts := broadcasttest.New(client)
	responses := make([]*webtest.Response, 8)
	atOnce(len(responses), func(i int) {
		responses[i] = join(client, room, fmt.Sprintf("参加者%d", i))
	})

	client.AssertDatabaseCount("participants", 1)
	joined := broadcasts.Broadcasted[events.ParticipantJoined]()
	if len(joined) != 1 {
		t.Fatalf("received %d admissions, want 1", len(joined))
	}
	name := client.Get(playPath(room)).AssertOK().Prop[string]("nickname")
	for _, res := range responses {
		res.AssertOK().AssertProp("nickname", name)
	}
}

func TestParticipantsAdmittedBeforeTheNewIndexKeepTheirSeats(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	participant := models.Participant{RoomID: room.ID, Nickname: "あお"}
	if err := model.Create(client.Context(), &participant); err != nil {
		t.Fatal(err)
	}

	browser := client.WithSession(map[string]any{fmt.Sprintf("participants.%d", room.ID): participant.ID})
	browser.Get(playPath(room)).AssertOK().AssertProp("nickname", "あお")
	browser.Post(joinPath(room), nickname("しろ")).AssertOK().AssertProp("nickname", "あお")
	client.AssertDatabaseCount("participants", 1)
}

func TestExpiredAdmissionStartsANewSeat(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"SESSION_LIFETIME": "1"}))
	room, _ := createRoom(t, client.Context())
	client.Get(joinPath(room)).AssertOK()
	join(client, room, "あお")
	client.Travel(2 * time.Minute)
	client.Get(joinPath(room)).AssertOK().AssertInertia("Participant/Join")
	join(client, room, "しろ").AssertOK().AssertProp("nickname", "しろ")
	client.AssertDatabaseCount("participants", 2)
}
