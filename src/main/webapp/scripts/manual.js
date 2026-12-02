'use strict';

missioniApp.factory('ManualService', function ($http, $resource) {

    return {
            get: function() {
                var promise = $http.get('api/rest/manual').then(function (response) {
                    return response.data;
                });
                return promise;
            },
            remove: function(id) {
                return $http.delete('api/rest/manual', {params: {id: id}}).then(function (response) {
                    return response.data;
                });
            }
    }
});

missioniApp.controller('ManualController', function ($scope, AccessToken, ManualService, ui) {
    $scope.accessToken = AccessToken.get();
    ManualService.get().then(function(data){
        $scope.manuals = data;
    });

    // deve essere boolean perché compaia il pulsante
    $scope.uploadPronto = false;

    $scope.confirmDelete = function (manual) {
        ui.confirmCRUD("Confermi l'eliminazione del manuale " + manual.nomeFile + "?", function (m) {
            ManualService.remove(m.id).then(function (data) {
                $scope.manuals = data;
            });
        }, manual);
    };

    $scope.manualeCaricato = function (result) {
        if (angular.isArray(result)) {
            $scope.manuals = result;
        }
    };
});
