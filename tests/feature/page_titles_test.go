package feature_test

import (
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/tests"
)

func TestPageTitlesDescribeTheActionWithoutRoomOrParticipantIdentifiers(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_NAME": "hayaoshi", "APP_DEBUG": "false"}))
	room, token := createRoom(t, client.Context())

	assertTitle := func(page *webtest.Response, title string) {
		t.Helper()
		page.AssertTitle(title).Reload().AssertTitle(title)
	}
	assertTitle(client.Get("/").AssertOK(), "参加コードで入る · hayaoshi")
	assertTitle(client.Get("/host/"+token).AssertOK(), "司会者の部屋 · hayaoshi")
	assertTitle(client.Get("/join/"+room.JoinCode).AssertOK(), "ニックネームで参加 · hayaoshi")
	join(client, room, "あお")
	assertTitle(client.Get("/play/"+room.JoinCode).AssertOK(), "参加者の早押し · hayaoshi")
	assertTitle(client.Get("/join/missing").AssertNotFound(), "エラー 404 · hayaoshi")
}
