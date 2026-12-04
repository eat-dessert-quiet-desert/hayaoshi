package feature_test

import (
	"context"
	"regexp"
	"strings"
	"testing"

	"go.laravel.com/db"

	"app/models"
	"app/tests"
)

var hostPath = regexp.MustCompile(`/host/[A-Za-z0-9]{32}$`)

func TestTheTopPageOffersToCreateARoom(t *testing.T) {
	client := tests.New(t)

	client.Get("/").AssertOK().AssertInertia("Home")
}

func TestCreatingARoomRedirectsToTheHostLink(t *testing.T) {
	client := tests.New(t)

	res := client.WithoutRedirects().Post("/rooms", nil).AssertFound()

	location := res.Header.Get("Location")
	if !hostPath.MatchString(location) {
		t.Fatalf("host link = %q, want /host/<32 letters and digits>", location)
	}
	client.AssertDatabaseCount("rooms", 1)
}

func TestTheHostScreenShowsTheJoinCodeAndLink(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	res := client.Get("/host/" + token).AssertOK().AssertInertia("Host/Lobby").
		AssertProp("joinCode", room.JoinCode)

	if !regexp.MustCompile(`^[0-9]{6}$`).MatchString(room.JoinCode) {
		t.Fatalf("join code = %q, want 6 digits", room.JoinCode)
	}
	if joinURL := res.Prop[string]("joinUrl"); !strings.HasSuffix(joinURL, "/join/"+room.JoinCode) {
		t.Fatalf("join url = %q, want it to end with /join/%s", joinURL, room.JoinCode)
	}
}

func TestReopeningTheHostLinkReturnsToTheSameRoom(t *testing.T) {
	client := tests.New(t)

	location := client.WithoutRedirects().Post("/rooms", nil).Header.Get("Location")
	first := client.Get(location).AssertOK().Prop[string]("joinCode")

	client.NewBrowser().Get(location).AssertOK().AssertProp("joinCode", first)
}

func TestEachRoomGetsItsOwnLinks(t *testing.T) {
	client := tests.New(t)
	a, tokenA := createRoom(t, client.Context())
	b, tokenB := createRoom(t, client.Context())

	if a.JoinCode == b.JoinCode || tokenA == tokenB {
		t.Fatalf("rooms share a link: join %q/%q, host %q/%q", a.JoinCode, b.JoinCode, tokenA, tokenB)
	}
	client.Get("/host/"+tokenB).AssertProp("joinCode", b.JoinCode)
}

func TestAnUnknownHostLinkIsNotFound(t *testing.T) {
	client := tests.New(t)
	room, _ := createRoom(t, client.Context())

	client.Get("/host/" + strings.Repeat("a", 32)).AssertNotFound()
	client.Get("/host/" + room.JoinCode).AssertNotFound()
}

func TestTheHostLinkIsNotStoredOrShown(t *testing.T) {
	client := tests.New(t)
	room, token := createRoom(t, client.Context())

	client.AssertDatabaseMissing("rooms", db.Values{"host_token_hash": token})
	client.Get("/host/"+token).AssertOK().AssertDontSee(room.HostTokenHash)
}

func createRoom(t *testing.T, ctx context.Context) (models.Room, string) {
	t.Helper()

	room, token, err := models.CreateRoom(ctx)
	if err != nil {
		t.Fatalf("create room: %v", err)
	}

	return room, token
}
