import type { Sdk } from "@/lib/sdks";

export const KEY_SETUP = "export EMISSA_API_KEY='emissa_test_…'";
const url = "https://emissa-api.kodenk.com.br/v1/companies";

// Read-only examples let visitors test their connection without issuing an invoice.
export const API_EXAMPLES: Record<Sdk["id"], string> = {
  node: `const response = await fetch(
  "${url}",
  { headers: { "X-API-Key": process.env.EMISSA_API_KEY } }
);

if (!response.ok) throw new Error(response.statusText);
console.log(await response.json());`,
  python: `import json
import os
from urllib.request import Request, urlopen

request = Request(
    "${url}",
    headers={"X-API-Key": os.environ["EMISSA_API_KEY"]},
)
with urlopen(request) as response:
    print(json.load(response))`,
  go: `package main

import ("io"; "net/http"; "os")

func main() {
    req, err := http.NewRequest("GET",
        "${url}", nil)
    if err != nil { panic(err) }
    req.Header.Set("X-API-Key", os.Getenv("EMISSA_API_KEY"))
    res, err := http.DefaultClient.Do(req)
    if err != nil { panic(err) }
    defer res.Body.Close()
    io.Copy(os.Stdout, res.Body)
}`,
  php: `<?php
$context = stream_context_create([
    'http' => [
        'header' => 'X-API-Key: ' . getenv('EMISSA_API_KEY'),
        'follow_location' => 0,
    ],
]);
echo file_get_contents(
    '${url}', false, $context
);`,
  ruby: `require "net/http"
require "json"

uri = URI("${url}")
response = Net::HTTP.get_response(uri, {
  "X-API-Key" => ENV.fetch("EMISSA_API_KEY")
})
response.value
puts JSON.parse(response.body)`,
  rust: `// cargo add reqwest --features blocking
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let response = reqwest::blocking::Client::new()
        .get("${url}")
        .header("X-API-Key", std::env::var("EMISSA_API_KEY")?)
        .send()?
        .error_for_status()?;
    println!("{}", response.text()?);
    Ok(())
}`,
  java: `import java.net.URI;
import java.net.http.*;

class NotaPF {
    public static void main(String[] args) throws Exception {
        var request = HttpRequest.newBuilder()
            .uri(URI.create("${url}"))
            .header("X-API-Key", System.getenv("EMISSA_API_KEY"))
            .GET().build();
        var response = HttpClient.newHttpClient().send(
            request, HttpResponse.BodyHandlers.ofString());
        System.out.println(response.body());
    }
}`,
  elixir: `Mix.install([{:req, "~> 0.5"}])

response = Req.get!(
  "${url}",
  headers: [{"x-api-key", System.fetch_env!("EMISSA_API_KEY")}]
)

IO.inspect(response.body)`,
  dotnet: `using System;
using System.Net.Http;

using var client = new HttpClient();
client.DefaultRequestHeaders.Add(
    "X-API-Key", Environment.GetEnvironmentVariable("EMISSA_API_KEY")
);
var companies = await client.GetStringAsync(
    "${url}"
);
Console.WriteLine(companies);`,
};
