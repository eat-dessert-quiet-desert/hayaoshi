package feature_test

import (
	"errors"
	"net/url"
	"slices"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/models"
	"app/tests"
)

func TestTheJoinLinkAsksForANickname(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	client.Get(joinPath(room)).AssertOK().AssertInertia("Participant/Join").
		AssertProp("joinCode", room.JoinCode).
		AssertProp("joinUrl", urlFor(t, client, "participants.store", "code", room.JoinCode)).
		AssertPropMissing("nextUrl").
		AssertProp("nicknameMaxLength", models.NicknameMaxLength)
}

func TestAnUnknownJoinLinkIsNotFound(t *testing.T) {
	client := tests.New(t)
	createRoom(t, client.Context())

	client.Get("/join/abcdef").AssertNotFound()
	client.Post("/join/abcdef", nickname("たろう")).AssertNotFound()
	client.Get("/play/abcdef").AssertNotFound()
	client.AssertDatabaseCount("participants", 0)
}

func TestEnteringANicknameLeadsToTheWaitingScreen(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	join(client, room, "たろう").
		AssertRedirect("/play/"+room.JoinCode).
		AssertOK().AssertInertia("Participant/Lobby").AssertProp("nickname", "たろう")

	client.AssertDatabaseHas("participants", db.Values{"room_id": room.ID, "nickname": "たろう"})
}

func TestTheJoinCodeLeadsToTheNicknameScreen(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	client.From("/").Post("/join", url.Values{"code": {room.JoinCode}}).
		AssertRedirect(joinPath(room)).
		AssertOK().AssertInertia("Participant/Join")
}

func TestAnUnknownOrEmptyJoinCodeIsRejected(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	for _, code := range []string{"", "   ", unusedJoinCode(room), token} {
		client.From("/").Post("/join", url.Values{"code": {code}}).
			AssertRedirectBackWithErrors("code").
			AssertInvalidMessage("code", "参加コードが見つかりません")
	}
}

func TestReopeningOnTheSameDeviceReturnsToTheSameParticipant(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	client.Get(joinPath(room)).
		AssertRedirect("/play/"+room.JoinCode).
		AssertInertia("Participant/Lobby").AssertProp("nickname", "たろう")
	client.Get("/play/"+room.JoinCode).AssertOK().AssertProp("nickname", "たろう")

	join(client, room, "じろう").AssertRedirect("/play/"+room.JoinCode).AssertProp("nickname", "たろう")
	client.AssertDatabaseCount("participants", 1)
}

func TestTheWaitingScreenSendsADeviceThatHasNotJoinedToTheNicknameScreen(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	client.NewBrowser().Get("/play/" + room.JoinCode).
		AssertRedirect(joinPath(room)).
		AssertInertia("Participant/Join")
}

func TestADeviceWhoseParticipantIsGoneJoinsAgain(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	if _, err := db.Table("participants").Delete(client.Context()); err != nil {
		t.Fatalf("delete participants: %v", err)
	}

	client.Get("/play/" + room.JoinCode).AssertRedirect(joinPath(room))
	join(client, room, "たろう").AssertRedirect("/play/"+room.JoinCode).AssertProp("nickname", "たろう")
}

func TestOneDeviceCanJoinTwoRooms(t *testing.T) {
	client := tests.New(t)
	a, _ := createRoom(t, client.Context())
	b, _ := createRoom(t, client.Context())

	join(client, a, "たろう")
	client.Get(joinPath(b)).AssertOK().AssertInertia("Participant/Join")
	join(client, b, "じろう")

	client.Get("/play/"+a.JoinCode).AssertProp("nickname", "たろう")
	client.Get("/play/"+b.JoinCode).AssertProp("nickname", "じろう")
}

func TestANicknameIsTrimmed(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	join(client, room, "  たろう　").AssertProp("nickname", "たろう")
}

func TestAnEmptyNicknameIsRejected(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	for _, blank := range []string{"", "   ", "　"} {
		client.From(joinPath(room)).Post(joinPath(room), nickname(blank)).
			AssertRedirectBackWithErrors("nickname")
	}
	client.AssertDatabaseCount("participants", 0)
}

func TestANicknameMayBeTwelveCharactersButNoLonger(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	longest := strings.Repeat("😀", models.NicknameMaxLength)

	client.From(joinPath(room)).Post(joinPath(room), nickname(longest+"😀")).
		AssertRedirectBackWithErrors("nickname").
		AssertInvalidMessage("nickname", "12文字まで")
	client.AssertDatabaseCount("participants", 0)

	join(client, room, longest).AssertProp("nickname", longest)
}

func TestANicknameTakenInTheRoomIsRejected(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	late := client.NewBrowser()
	late.From(joinPath(room)).Post(joinPath(room), nickname(" たろう ")).
		AssertRedirectBackWithErrors("nickname").
		AssertInvalidMessage("nickname", "この名前は使われています")
	late.Get("/play/" + room.JoinCode).AssertRedirect(joinPath(room))
	client.AssertDatabaseCount("participants", 1)

	join(late, room, "じろう").AssertProp("nickname", "じろう")
}

func TestTheSameNicknameIsFreeInAnotherRoom(t *testing.T) {
	client := tests.New(t)
	a, _ := createRoom(t, client.Context())
	b, _ := createRoom(t, client.Context())

	join(client, a, "たろう")
	join(client.NewBrowser(), b, "たろう").AssertProp("nickname", "たろう")
}

func TestJoiningARoomTwiceWithTheSameNicknameKeepsOne(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	if _, _, err := models.JoinRoom(client.Context(), room, "たろう", "first"); err != nil {
		t.Fatalf("first join: %v", err)
	}
	if _, _, err := models.JoinRoom(client.Context(), room, "たろう", "second"); !errors.Is(err, models.ErrNicknameTaken) {
		t.Fatalf("second join = %v, want ErrNicknameTaken", err)
	}
	client.AssertDatabaseCount("participants", 1)
}

func TestTheHostScreenListsNicknamesInJoinOrder(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())
	other, _ := createRoom(t, client.Context())

	host := client.NewBrowser()
	if got := host.Get("/host/" + token).AssertOK().Prop[[]string]("nicknames"); len(got) != 0 {
		t.Fatalf("nicknames before anyone joined = %v, want none", got)
	}

	join(client, room, "たろう")
	join(client.NewBrowser(), room, "じろう")
	join(client.NewBrowser(), other, "よその人")

	got := host.Get("/host/" + token).AssertOK().Prop[[]string]("nicknames")
	if want := []string{"たろう", "じろう"}; !slices.Equal(got, want) {
		t.Fatalf("nicknames = %v, want %v", got, want)
	}
}

func TestAParticipantCannotReachTheHostScreen(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())
	join(client, room, "たろう")

	client.Get("/host/" + room.JoinCode).AssertNotFound()
}

func join(client *laraveltest.Client, room models.Room, name string) *webtest.Response {
	return client.From(joinPath(room)).Post(joinPath(room), nickname(name))
}

func nickname(name string) url.Values {
	return url.Values{"nickname": {name}}
}

func unusedJoinCode(room models.Room) string {
	if room.JoinCode == "000000" {
		return "000001"
	}

	return "000000"
}
